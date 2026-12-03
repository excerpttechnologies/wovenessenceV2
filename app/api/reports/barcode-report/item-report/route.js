import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { escapeRegex } from '@/lib/validate';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { canonicalBarcodeValue, composedValueOf, encodedBarcodeValue, unitNumberOf } from '@/lib/barcodeValue';
import StockMovement from '@/models/StockMovement';
import Grc from '@/models/Grc';
import Item from '@/models/Item';
import ProductGroup from '@/models/ProductGroup';
import Hsn from '@/models/Hsn';
import Uom from '@/models/Uom';
import Tax from '@/models/Tax';
import CompanyLocation from '@/models/CompanyLocation';
import StockPoint from '@/models/StockPoint';
import EcommerceProduct from '@/models/EcommerceProduct';
import StockTransfer from '@/models/StockTransfer';
import StockAdjustment from '@/models/StockAdjustment';
import IcDeliveryChallan from '@/models/IcDeliveryChallan';
import StoreDeliveryChallan from '@/models/StoreDeliveryChallan';
import { Supplier } from '@/lib/contacts';
import { json, num, r2, requireReportScope, barcodeLocationFilter } from '@/lib/reports';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { erpImageForBarcode, imageUrl } from '@/lib/inventory';

/* /api/reports/barcode-report/item-report?q=<item code or E-Com ID>

   THE ITEM-CENTRIC BARCODE REPORT.

   The Barcode Report used to answer one item's barcode rows as a plain list.
   That list is still useful, but it never drew a barcode: it only printed the
   stored number. This route answers everything the reporting screen needs in
   ONE read, so the graphic and the data beside it cannot disagree:

     item      item master (plus the E-commerce product when one exists)
     prices    purchase / RSP / offer / WSP / DP, from the newest priced unit
     supplier  the supplier on the newest unit, and every supplier in the set
     barcodes  every unit of the item, each with the value its bars encode
     movements the stock ledger for those units, oldest first
     totals    receipts, issues, closing balance and net amount
     stock     the in-stock units grouped by location and stock point

   The bars encode the unit's OWN barcode number (`encodedBarcodeValue`), never
   the composed reference (`G1313*05182*1*6`) - that is reference text printed
   beside the bars. Nothing is generated here: a unit without a number says so
   rather than inventing one.

   Search is exact on purpose: an item code, an E-Com ID, an item name, or a
   barcode number. Fuzzy matching an item code would mix different items into
   one "report", which is worse than finding nothing. */

const str = (v) => String(v ?? '').trim();
const exact = (value) => new RegExp('^' + escapeRegex(str(value)) + '$', 'i');
const ids = (values) => [...new Set(
  values.filter((value) => value && isValidObjectId(String(value))).map(String)
)];

/* Movement rows store a type, not a sentence. The table is read by people, so
   the common events get their everyday names; an unknown type still shows
   itself rather than disappearing. */
const MOVEMENT_LABELS = {
  GRC_IN: 'Goods Receipt',
  GRC_VOID: 'GRC Void / Vendor Return',
  TRANSFER_OUT: 'Stock Transfer Out',
  TRANSFER_IN: 'Stock Transfer In',
  TRANSFER_RETURN_OUT: 'Transfer Return Out',
  TRANSFER_RETURN_IN: 'Transfer Return In',
  POS_OUT: 'Sale',
  POS_RETURN_IN: 'Sale Return',
  ADJUST_IN: 'Adjustment In',
  ADJUST_OUT: 'Adjustment Out',
  ORIGIN_CORRECTION: 'Origin / Detail Correction',
  ECOM_OUT: 'E-commerce Transfer Out',
  SPLIT_OUT: 'Barcode Split Out',
  SPLIT_IN: 'Barcode Split In',
  SPLIT_REVERSE: 'Barcode Split Reversed',
  MERGE_OUT: 'Barcode Merge Out',
  MERGE_IN: 'Barcode Merge In',
  MERGE_REVERSE: 'Barcode Merge Reversed',
};

/* Documents that name the stock point a movement happened at. GRC also
   carries the point's name denormalised; the others carry its id.

   'stockTransferReturn' is deliberately absent: a return is stored on the
   TRANSFER document, whose toStockPointId is the destination's point - the
   opposite end from where the returned goods land. The movement's own
   location is the only honest answer there, so it falls through to the
   first point at that location. */
const REF_MODELS = {
  grc: { model: Grc, field: 'stockPointId', nameField: 'stockPointName' },
  stockTransfer: { model: StockTransfer, field: 'toStockPointId' },
  stockAdjustment: { model: StockAdjustment, field: 'stockPointId' },
  icDeliveryChallan: { model: IcDeliveryChallan, field: 'stockPointId' },
  storeDeliveryChallan: { model: StoreDeliveryChallan, field: 'stockPointId' },
};

const ITEM_FIELDS = 'name itemCode description subGroupId hsnId uomId image rsp wsp itemType';

const BARCODE_FIELDS = [
  'barcodeNo', 'barcodeGenerated', 'oldBarcode', 'itemId', 'itemCode', 'itemName',
  'supplierId', 'grcId', 'grcNo', 'qty', 'qtyNum', 'uom', 'hsn', 'purRate',
  'finalNet', 'gst', 'retailPrice', 'offerPrice', 'wspPrice', 'dpPrice', 'disc',
  'discount', 'p_m_f', 'designNo', 'printDescription', 'supplierDescription',
  'imageUrl', 'filePath', 'status', 'currentLocationId', 'locationId', 'stockDate',
  'stockAge', 'createdAt', 'source', 'billSlNo', 'serialNo', 'batchNo',
  'transferNo', 'billingNo', 'supplierTaxRegion', 'gstSlab',
].join(' ');

const SUPPLIER_FIELDS = [
  'businessName', 'firstName', 'lastName', 'contactId', 'gstNo',
  'billingAddressLine1', 'billingAddressLine2', 'billingCity', 'billingState',
  'billingZipCode', 'billingMobile', 'billingEmail',
].join(' ');

function supplierNameOf(supplier) {
  if (!supplier) return '';
  return str(supplier.businessName)
    || [supplier.firstName, supplier.lastName].filter(Boolean).join(' ')
    || '';
}

function supplierAddressOf(supplier) {
  if (!supplier) return '';
  return [
    supplier.billingAddressLine1,
    supplier.billingAddressLine2,
    supplier.billingCity,
    supplier.billingState,
    supplier.billingZipCode,
  ].map(str).filter(Boolean).join(', ');
}

/* Item.image is Mixed: a plain URL on older records, or an array of the item
   form's uploaded file objects. Both shapes answer the one URL they mean. */
function imageSourceOf(value) {
  const first = Array.isArray(value) ? value.find(Boolean) : value;
  if (!first) return '';
  if (typeof first === 'string') return str(first);
  return str(first.url || first.imageUrl || first.src || first.path || first.filePath);
}

/* The stock point of each movement: its document's point when the document
   names one, else the first point at the location the movement happened at.
   A movement with no point at all answers '' - the table says '-' rather than
   guessing a warehouse. */
async function referencePoints(movements) {
  const byModel = new Map();
  movements.forEach((m) => {
    const model = str(m.refModel);
    const refId = str(m.refId);
    if (!REF_MODELS[model] || !isValidObjectId(refId)) return;
    if (!byModel.has(model)) byModel.set(model, new Set());
    byModel.get(model).add(refId);
  });

  const out = new Map();
  await Promise.all([...byModel].map(async ([model, refs]) => {
    const spec = REF_MODELS[model];
    const fields = [spec.field, spec.nameField].filter(Boolean).join(' ');
    const docs = await spec.model.find({ _id: { $in: [...refs] } }).select(fields).lean();
    docs.forEach((doc) => {
      out.set(model + ':' + String(doc._id), {
        stockPointId: str(doc[spec.field]),
        stockPointName: spec.nameField ? str(doc[spec.nameField]) : '',
      });
    });
  }));
  return out;
}

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();

  const scope = await requireReportScope(session, sp, { allowAllLocations: true });
  if (!scope.ok) return scope.response;
  const { businessId, locationId, locationIds, access } = scope;

  if (!businessId) return json({ error: 'Select a business in the top bar.' }, 422);

  const denied = await screenDenial({
    session,
    screen: SCREENS.BARCODE_REPORT,
    label: 'the barcode report',
    action: PERM.READ,
    businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  /* a NUL can be pasted, but MongoDB refuses a regex holding one */
  const q = str(sp.get('q')).replace(/\u0000/g, '');
  if (!q) return json({ error: 'Enter an Item Code or E-Com ID.' }, 422);

  /* ------------------------------------------------------------------ item */
  const [itemByCode, ecomByCode] = await Promise.all([
    Item.findOne({ businessId, itemCode: exact(q) }).select(ITEM_FIELDS).lean(),
    EcommerceProduct.findOne({ businessId, ecommItemCode: exact(q) })
      .select('itemId ecommItemCode image displayName status isPublished').lean(),
  ]);

  let item = itemByCode;
  let matchedBy = itemByCode ? 'itemCode' : '';

  if (!item && ecomByCode?.itemId && isValidObjectId(String(ecomByCode.itemId))) {
    item = await Item.findOne({ _id: ecomByCode.itemId, businessId }).select(ITEM_FIELDS).lean();
    if (item) matchedBy = 'ecommItemCode';
  }

  if (!item) {
    item = await Item.findOne({ businessId, name: exact(q) }).select(ITEM_FIELDS).lean();
    if (item) matchedBy = 'name';
  }

  /* a barcode number may be the thing the operator knows: find the unit, then
     its item. An imported unit whose item master is missing still reports -
     the barcode carries the item's name and code. */
  let barcodeHit = null;
  if (!item) {
    barcodeHit = await BarcodeLabel.findOne({
      businessId: str(businessId),
      $or: [{ itemCode: exact(q) }, { barcodeNo: exact(q) }, { barcodeGenerated: exact(q) }],
    }).lean();
    if (barcodeHit?.itemId && isValidObjectId(String(barcodeHit.itemId))) {
      item = await Item.findOne({ _id: barcodeHit.itemId, businessId }).select(ITEM_FIELDS).lean();
      if (item) matchedBy = 'barcode';
    }
    if (!item && barcodeHit) {
      item = {
        _id: barcodeHit.itemId || null,
        name: str(barcodeHit.itemName),
        itemCode: str(barcodeHit.itemCode),
        description: str(barcodeHit.printDescription) || str(barcodeHit.supplierDescription),
        subGroupId: null,
        hsnId: null,
        uomId: null,
        image: '',
        rsp: null,
        wsp: null,
        itemType: '',
      };
      matchedBy = 'barcode';
    }
  }

  if (!item) return json({ error: `No item found for "${q}".` }, 404);

  const itemId = item._id && isValidObjectId(String(item._id)) ? String(item._id) : '';
  const itemCode = str(item.itemCode);
  const itemName = str(item.name);

  /* --------------------------------------------------------------- barcodes */
  /* The item's id is the identity; its code is the legacy key older rows were
     written with. The NAME is only a last resort - two items may share one,
     and matching it beside a known id would fold another item's units into
     this report. */
  const barcodeOr = [];
  if (itemId) barcodeOr.push({ itemId });
  if (itemCode) barcodeOr.push({ itemCode: exact(itemCode) });
  else if (itemName) barcodeOr.push({ itemName: exact(itemName) });
  if (barcodeHit?._id) barcodeOr.push({ _id: barcodeHit._id });
  if (!barcodeOr.length) barcodeOr.push({ _id: null });

  const barcodeQuery = { businessId: str(businessId), $or: barcodeOr };
  const locationClauses = [];
  if (access.isRestricted) {
    const clause = barcodeLocationFilter(locationId ? [locationId] : locationIds);
    if (clause) locationClauses.push(clause);
  } else if (locationId) {
    const clause = barcodeLocationFilter([locationId], { allowUnassigned: true });
    if (clause) locationClauses.push(clause);
  }
  if (locationClauses.length) barcodeQuery.$and = locationClauses;

  const barcodes = await BarcodeLabel.find(barcodeQuery)
    .select(BARCODE_FIELDS)
    .sort({ createdAt: -1, _id: -1 })
    .limit(5000)
    .lean();

  const barcodeIds = ids(barcodes.map((b) => b._id));
  const barcodeNos = [...new Set(barcodes
    .flatMap((b) => [unitNumberOf(b), b.barcodeNo, b.barcodeGenerated])
    .map(str).filter(Boolean))];

  const supplierIds = ids(barcodes.map((b) => b.supplierId));
  const grcIds = ids(barcodes.map((b) => b.grcId));

  /* ------------------------------------------------------------ movements */
  const movementOr = [];
  if (barcodeIds.length) movementOr.push({ barcodeId: { $in: barcodeIds } });
  if (barcodeNos.length) movementOr.push({ barcodeNo: { $in: barcodeNos } });
  const movements = movementOr.length
    ? await StockMovement.find({ businessId, $or: movementOr })
      .sort({ at: 1, createdAt: 1, _id: 1 })
      .lean()
    : [];

  /* the same row can answer both clauses - one _id is one event */
  const movementById = new Map(movements.map((m) => [String(m._id), m]));
  const uniqueMovements = [...movementById.values()];

  /* --------------------------------------------------------- master data */
  const [
    ecom,
    sub,
    hsn,
    uomDoc,
    supplierDocs,
    grcDocs,
    movementRefs,
  ] = await Promise.all([
    itemId
      ? EcommerceProduct.findOne({ businessId, itemId })
        .select('itemId ecommItemCode image displayName status isPublished').lean()
      : Promise.resolve(null),
    item.subGroupId && isValidObjectId(String(item.subGroupId))
      ? ProductGroup.findById(item.subGroupId).select('name parentId').lean()
      : Promise.resolve(null),
    item.hsnId && isValidObjectId(String(item.hsnId))
      ? Hsn.findById(item.hsnId).select('code taxSlabs').lean()
      : Promise.resolve(null),
    item.uomId && isValidObjectId(String(item.uomId))
      ? Uom.findById(item.uomId).select('name shortName').lean()
      : Promise.resolve(null),
    supplierIds.length
      ? Supplier.find({ _id: { $in: supplierIds } }).select(SUPPLIER_FIELDS).lean()
      : Promise.resolve([]),
    grcIds.length
      ? Grc.find({ _id: { $in: grcIds } })
        .select('grcNumber vendorDocNo stockPointId stockPointName').lean()
      : Promise.resolve([]),
    referencePoints(uniqueMovements),
  ]);

  const group = sub?.parentId && isValidObjectId(String(sub.parentId))
    ? await ProductGroup.findById(sub.parentId).select('name').lean()
    : null;
  const slabId = hsn?.taxSlabs?.[0]?.gstTaxNameId;
  const slab = slabId && isValidObjectId(String(slabId))
    ? await Tax.findById(slabId).select('taxName').lean()
    : null;

  const supplierById = new Map(supplierDocs.map((s) => [String(s._id), s]));
  const grcById = new Map(grcDocs.map((g) => [String(g._id), g]));

  const supplierReadDenied = supplierDocs.length
    ? await screenDenial({
      session,
      screen: SCREENS.SUPPLIER,
      label: 'suppliers',
      action: PERM.READ,
      businessId,
    })
    : null;
  const mayReadSupplierDetails = !supplierReadDenied;

  /* locations: the units' current / origin locations and both sides of every
     movement. Read after the ledger so one query serves the whole answer. */
  const locationKeys = ids([
    ...barcodes.flatMap((b) => [b.currentLocationId, b.locationId]),
    ...uniqueMovements.flatMap((m) => [m.fromLocationId, m.toLocationId]),
  ]);
  const [locations, stockPoints] = await Promise.all([
    locationKeys.length
      ? CompanyLocation.find({ _id: { $in: locationKeys } }).select('name businessId').lean()
      : Promise.resolve([]),
    StockPoint.find({ businessId }).select('stockPoint locationId').lean(),
  ]);

  const locationById = new Map(locations.map((l) => [String(l._id), l]));
  const pointById = new Map(stockPoints.map((p) => [String(p._id), p]));
  const pointsByLocation = new Map();
  stockPoints.forEach((p) => {
    const key = str(p.locationId);
    if (!pointsByLocation.has(key)) pointsByLocation.set(key, []);
    pointsByLocation.get(key).push(p);
  });
  const firstPointOf = (locId) => {
    const point = pointsByLocation.get(str(locId))?.[0];
    return point ? { stockPointId: String(point._id), stockPointName: str(point.stockPoint) } : null;
  };

  const pointName = (pointId, fallbackName = '') => {
    const point = pointById.get(str(pointId));
    return fallbackName || str(point?.stockPoint) || '';
  };

  const grcPointOf = (barcode) => {
    const grc = grcById.get(str(barcode.grcId));
    if (!grc) return null;
    const id = str(grc.stockPointId);
    const name = pointName(id, str(grc.stockPointName));
    return id || name ? { stockPointId: id, stockPointName: name } : null;
  };

  /* -------------------------------------------------------- barcode rows */
  const barcodeRows = barcodes.map((b) => {
    const supplier = supplierById.get(str(b.supplierId));
    const location = locationById.get(str(b.currentLocationId || b.locationId));
    const origin = locationById.get(str(b.locationId));
    const grc = grcById.get(str(b.grcId));
    const unitNo = unitNumberOf(b) || str(b.barcodeNo);
    return {
      _id: String(b._id),
      barcodeNo: unitNo,
      barcodeGenerated: composedValueOf(b) || canonicalBarcodeValue(b.barcodeGenerated),
      /* THE VALUE THE BARS ENCODE - the unit's own number ("8A1881"), never
         the composed reference beside it. A row with no number answers ''. */
      encodedValue: encodedBarcodeValue(b),
      status: str(b.status),
      qty: num(b.qtyNum ?? b.qty),
      uom: str(b.uom),
      locationId: str(b.currentLocationId || b.locationId),
      location: str(location?.name),
      originLocation: str(origin?.name),
      grcNo: str(grc?.grcNumber) || str(b.grcNo),
      grcDate: b.stockDate || b.createdAt || null,
      hsn: str(b.hsn),
      gstSlab: str(b.gstSlab),
      pma: str(b.p_m_f),
      designNo: str(b.designNo) || str(b.supplierDescription),
      description: str(b.printDescription) || str(b.supplierDescription),
      supplierId: str(b.supplierId),
      supplierName: mayReadSupplierDetails ? supplierNameOf(supplier) : '',
      supplierCode: mayReadSupplierDetails ? str(supplier?.contactId) : '',
      purchaseRate: num(b.purRate),
      finalNet: num(b.finalNet),
      gst: num(b.gst),
      rsp: num(b.retailPrice),
      offerPrice: num(b.offerPrice),
      wsp: num(b.wspPrice),
      dp: num(b.dpPrice),
      discount: num(b.disc ?? b.discount),
      imageUrl: imageUrl(b.imageUrl || b.filePath || '', b.barcodeNo || b.oldBarcode, b.oldBarcode),
      legacyImageUrl: erpImageForBarcode(b.barcodeNo) || erpImageForBarcode(b.oldBarcode),
      stockPointId: '',
      stockPoint: '',
    };
  });

  const barcodeById = new Map();
  const barcodeByNo = new Map();
  const rawBarcodeById = new Map(barcodes.map((b) => [String(b._id), b]));
  barcodeRows.forEach((row) => {
    barcodeById.set(row._id, row);
    if (row.barcodeNo) barcodeByNo.set(row.barcodeNo, row);
  });

  /* ------------------------------------------------------ movement rows */
  let balance = 0;
  const outbound = new Set([
    'TRANSFER_OUT', 'TRANSFER_RETURN_OUT', 'POS_OUT', 'ECOM_OUT',
    'SPLIT_OUT', 'MERGE_OUT',
  ]);
  const movementRows = uniqueMovements.map((m) => {
    const barcode = barcodeById.get(str(m.barcodeId)) || barcodeByNo.get(str(m.barcodeNo));
    const qty = num(m.qty);
    balance = r2(balance + qty);
    const atLocationId = qty >= 0 ? m.toLocationId : m.fromLocationId;
    const locationIdKey = str(atLocationId);
    const ref = movementRefs.get(str(m.refModel) + ':' + str(m.refId));
    const refPoint = ref?.stockPointId
      ? { stockPointId: ref.stockPointId, stockPointName: pointName(ref.stockPointId, ref.stockPointName) }
      : (ref?.stockPointName ? { stockPointId: '', stockPointName: ref.stockPointName } : null);
    /* a despatch leaves the point the goods are at; a receipt arrives at the
       document's point. GRC_VOID is negative but its point is the GRC's, so
       it is deliberately not in the outbound list. */
    const point = outbound.has(str(m.type))
      ? (firstPointOf(locationIdKey) || refPoint)
      : (refPoint || firstPointOf(locationIdKey));
    const finalPrice = num(barcode?.purchaseRate);
    const row = {
      _id: String(m._id),
      barcodeNo: barcode?.barcodeNo || str(m.barcodeNo),
      location: str(locationById.get(locationIdKey)?.name),
      locationId: locationIdKey,
      docDate: m.at || m.createdAt || null,
      docNo: str(m.refNo),
      message: MOVEMENT_LABELS[m.type] || str(m.type),
      movementType: str(m.type),
      stockPoint: point?.stockPointName || '',
      stockPointId: point?.stockPointId || '',
      receipts: qty > 0 ? qty : null,
      issues: qty < 0 ? Math.abs(qty) : null,
      balanceQty: balance,
      finalPrice,
      netAmount: r2(Math.abs(qty) * finalPrice),
    };
    if (barcode) {
      barcode.stockPointId = row.stockPointId;
      barcode.stockPoint = row.stockPoint;
    }
    return row;
  });

  /* the in-stock units grouped by where they are and where they sit.
     A unit whose quantity has run down to zero is not stock, whatever status
     it still carries - counting it would show a location holding "127
     barcodes" and nothing in them. */
  const stockGrouped = new Map();
  barcodeRows.forEach((barcode) => {
    if (barcode.status !== BARCODE_STATUS.IN_STOCK) return;
    if (!(barcode.qty > 0)) return;
    const grcPoint = grcPointOf(rawBarcodeById.get(barcode._id) || {});
    /* Where the unit is NOW matters more than where it arrived: a transferred
       unit's last movement names the point it reached, and the GRC's point is
       only the fallback for a unit with no movement of its own. */
    const point = (barcode.stockPoint ? {
      stockPointId: barcode.stockPointId,
      stockPointName: barcode.stockPoint,
    } : (grcPoint || firstPointOf(barcode.locationId)));
    const key = [barcode.locationId, point?.stockPointName || ''].join('||');
    const current = stockGrouped.get(key) || {
      locationId: barcode.locationId || '',
      location: barcode.location || 'Unassigned',
      stockPoint: point?.stockPointName || '',
      qty: 0,
      barcodes: 0,
    };
    current.qty = r2(current.qty + barcode.qty);
    current.barcodes += 1;
    stockGrouped.set(key, current);
    barcode.stockPoint = point?.stockPointName || barcode.stockPoint;
    barcode.stockPointId = point?.stockPointId || barcode.stockPointId;
  });

  /* --------------------------------------------------------- item & prices */
  const priced = barcodeRows.find((row) => row.purchaseRate || row.rsp || row.wsp || row.offerPrice || row.dp)
    || barcodeRows[0]
    || null;
  const newestSupplierRow = barcodeRows.find((row) => row.supplierId) || null;
  const primarySupplier = supplierById.get(str(newestSupplierRow?.supplierId)) || null;

  const gstValue = priced?.gst || num(barcodeRows.find((row) => row.gst)?.gst);
  const gstSlab = str(slab?.taxName)
    || str(priced?.gstSlab)
    || (gstValue ? `GST ${gstValue} %` : '');

  const itemImage = imageUrl(imageSourceOf(item.image))
    || imageUrl(str(ecom?.image))
    || barcodeRows.find((row) => row.imageUrl)?.imageUrl
    || barcodeRows.find((row) => row.legacyImageUrl)?.legacyImageUrl
    || '';

  const statusCounts = barcodeRows.reduce((acc, row) => {
    const key = row.status || 'UNKNOWN';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  const totalReceipts = r2(movementRows.reduce((sum, row) => sum + num(row.receipts), 0));
  const totalIssues = r2(movementRows.reduce((sum, row) => sum + num(row.issues), 0));
  const totalNetAmount = r2(movementRows.reduce((sum, row) => sum + num(row.netAmount), 0));
  const closingBalance = movementRows.length ? movementRows[movementRows.length - 1].balanceQty : 0;
  const stockOnHand = r2(barcodeRows
    .filter((row) => row.status === BARCODE_STATUS.IN_STOCK)
    .reduce((sum, row) => sum + num(row.qty), 0));

  const suppliersInSet = supplierDocs.map((supplier) => ({
    _id: String(supplier._id),
    name: supplierNameOf(supplier),
    code: mayReadSupplierDetails ? str(supplier.contactId) : '',
  }));

  return json({
    search: { text: q, matchedBy },
    item: {
      _id: itemId,
      name: itemName || str(barcodeRows[0]?.description) || itemCode,
      itemCode,
      ecommItemCode: str(ecom?.ecommItemCode) || str(ecomByCode?.ecommItemCode),
      description: str(item.description)
        || str(priced?.description)
        || str(barcodeRows[0]?.description),
      group: str(group?.name) || (sub && !sub.parentId ? str(sub.name) : ''),
      subGroup: sub && sub.parentId ? str(sub.name) : '',
      hsn: str(hsn?.code) || str(barcodeRows.find((row) => row.hsn)?.hsn) || '',
      gstSlab,
      gst: gstValue,
      uom: str(uomDoc?.shortName) || str(uomDoc?.name) || str(priced?.uom),
      designNo: str(priced?.designNo) || '',
      pma: str(priced?.pma) || '',
      itemType: str(item.itemType),
      imageUrl: itemImage,
      ecommerceStatus: str(ecom?.status),
      isPublished: Boolean(ecom?.isPublished),
    },
    prices: {
      purchaseRate: num(priced?.purchaseRate),
      finalNet: num(priced?.finalNet),
      discount: num(priced?.discount),
      gst: gstValue,
      rsp: num(priced?.rsp) || num(item.rsp),
      offerPrice: num(priced?.offerPrice),
      wsp: num(priced?.wsp) || num(item.wsp),
      dp: num(priced?.dp),
      source: priced ? { barcodeNo: priced.barcodeNo, barcodeId: priced._id } : null,
    },
    supplier: {
      id: primarySupplier ? String(primarySupplier._id) : '',
      name: mayReadSupplierDetails ? supplierNameOf(primarySupplier) : '',
      code: mayReadSupplierDetails ? str(primarySupplier?.contactId) : '',
      gstin: mayReadSupplierDetails ? str(primarySupplier?.gstNo) : '',
      contact: mayReadSupplierDetails ? str(primarySupplier?.billingMobile) : '',
      email: mayReadSupplierDetails ? str(primarySupplier?.billingEmail) : '',
      address: mayReadSupplierDetails ? supplierAddressOf(primarySupplier) : '',
      taxRegion: mayReadSupplierDetails
        ? (str(primarySupplier?.billingState) || str(newestSupplierRow?.supplierTaxRegion))
        : '',
      detailsRestricted: Boolean(supplierReadDenied),
    },
    suppliers: mayReadSupplierDetails ? suppliersInSet : [],
    barcodes: barcodeRows,
    barcodeCount: barcodeRows.length,
    statusCounts,
    stockOnHand,
    movements: movementRows,
    totals: {
      movementCount: movementRows.length,
      receipts: totalReceipts,
      issues: totalIssues,
      closingBalance,
      netAmount: totalNetAmount,
    },
    stockSummary: [...stockGrouped.values()],
  });
}

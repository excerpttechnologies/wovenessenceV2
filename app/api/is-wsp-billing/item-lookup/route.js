import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAnyAction, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { barcodeLocked, challanStockResponse, otherReservation } from '@/lib/deliveryChallanReservations';
import { challanSourceFilter } from '@/lib/icBarcodeLookup';
import { escapeRegex } from '@/lib/validate';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { uomTypeOf } from '@/lib/barcodeUnits';
import { barcodeWspRate, storeLineMetadata } from '@/lib/storeDocumentView';
import { resolveGstRate, gstModeForLocations } from '@/lib/storeGst';
import CompanyLocation from '@/models/CompanyLocation';
import { Customer } from '@/lib/contacts';
import { isValidObjectId } from 'mongoose';

const SCREEN = { screen: SCREENS.IS_WSP_BILLING, label: 'inter store WSP billing' };
const json = (d, s = 200) => Response.json(d, { status: s });

/**
 * GET /api/is-wsp-billing/item-lookup
 *
 * Looks up a barcode (or unique itemCode match) at the authorized source
 * business, location, and stock point, returning ONLY explicit WSP pricing
 * (wspPrice / wsp) — never RSP, offer price, DP, or cost price.
 */
export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  const barcode = (sp.get('barcode') || '').trim();
  const suggest = sp.get('suggest') === '1';

  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: sp.get('business'),
    locationId: sp.get('location'),
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  const business = scope.businessId || sp.get('business');
  const location = scope.locationId || sp.get('location');
  if (!business || !location) {
    return json({ error: 'Select the source company and location.' }, 422);
  }

  const denied = await screenDenialAnyAction({
    session,
    screens: [SCREEN.screen],
    label: SCREEN.label,
    actions: [PERM.READ, PERM.CREATE],
    businessId: business,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const baseFilter = {
    ...challanSourceFilter({
      businessId: business,
      locationId: location,
      stockPoint: sp.get('stockPoint') || '',
    }),
    status: BARCODE_STATUS.IN_STOCK,
    qtyNum: { $gt: 0 },
  };

  if (suggest) {
    if (barcode.length < 2) return json({ choices: [] });
    const rx = new RegExp(escapeRegex(barcode), 'i');
    const docs = await BarcodeLabel.find({
      ...baseFilter,
      $or: [{ barcodeNo: rx }, { itemCode: rx }, { supplierDescription: rx }],
    })
      .select('barcodeNo barcodeGenerated itemCode supplierDescription qtyNum uom uomType wspPrice wsp hsn dcReservation.dcId dcReservation.dcNo')
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();
    const seen = new Set();
    const choices = [];
    for (const d of docs) {
      const code = d.barcodeNo || d.barcodeGenerated || '';
      if (!code || seen.has(code)) continue;
      seen.add(code);
      choices.push({
        barcodeNo: code,
        itemCode: d.itemCode || '',
        description: d.supplierDescription || '',
        qty: d.dcReservation?.dcId ? 0 : Number(d.qtyNum) || 0,
        reservedAgainst: d.dcReservation?.dcNo || null,
        uom: d.uom || d.uomType || '',
        wspRate: barcodeWspRate(d),
      });
    }
    return json({ choices });
  }

  if (!barcode) return json({ found: null });

  const rx = new RegExp('^\\s*' + escapeRegex(barcode) + '\\s*$', 'i');
  let rows = await BarcodeLabel.find({
    ...baseFilter,
    $or: [{ barcodeNo: rx }, { barcodeGenerated: rx }],
  })
    .sort({ createdAt: 1, _id: 1 })
    .lean();

  if (!rows.length) {
    rows = await BarcodeLabel.find({ ...baseFilter, itemCode: rx })
      .sort({ createdAt: 1, _id: 1 })
      .lean();
    const codes = [...new Set(rows.map((r) => r.barcodeNo || r.barcodeGenerated).filter(Boolean))];
    if (codes.length > 1) {
      return json({ error: 'Multiple barcodes match this item code. Choose one: ' + codes.slice(0, 15).join(', '), choices: codes.slice(0, 15) }, 409);
    }
  }

  if (!rows.length) return json({ found: null });
  const locked = otherReservation(rows);
  if (locked) return challanStockResponse(barcodeLocked(locked));

  const first = rows[0];
  const availableQty = Math.round(
    rows.reduce((sum, r) => sum + (Number(r.qtyNum) || 0), 0) * 100
  ) / 100;

  // Explicit WSP ONLY — never falls back to RSP or Cost Price
  const wspRate = barcodeWspRate(first);
  const hsn = String(first.hsn || first.hsnCode || '').trim();
  const metadata = await storeLineMetadata(first);

  let gstPct = 0;
  let taxName = '';
  let gstMode = null;
  const toLocationId = sp.get('toLocationId');
  const customerId = sp.get('customerId');
  if (isValidObjectId(customerId)) {
    const [srcLoc, cust] = await Promise.all([
      CompanyLocation.findById(location).select('state gstin').lean(),
      Customer.findById(customerId).select('billingState gstNo').lean(),
    ]);
    if (cust) gstMode = gstModeForLocations(srcLoc, { state: cust.billingState, gstin: cust.gstNo });
  } else if (isValidObjectId(toLocationId)) {
    const [srcLoc, dstLoc] = await Promise.all([
      CompanyLocation.findById(location).select('state gstin').lean(),
      CompanyLocation.findById(toLocationId).select('state gstin').lean(),
    ]);
    gstMode = gstModeForLocations(srcLoc, dstLoc);
  }
  if (hsn) {
    const resolved = await resolveGstRate({
      businessId: business,
      hsnCode: hsn,
      amount: wspRate || 0,
    });
    gstPct = resolved.gstPct || 0;
    taxName = resolved.taxName || '';
    if (!gstMode) gstMode = resolved.mode || null;
  }

  // Strictly omit cost price / purchase rate / profit fields
  return json({
    found: {
      barcodeNo: first.barcodeNo || first.barcodeGenerated || barcode,
      barcodeId: String(first._id),
      itemId: metadata.itemId ? String(metadata.itemId) : null,
      itemCode: metadata.itemCode,
      itemName: metadata.itemName,
      supplierDescription: String(first.supplierDescription || first.printDescription || '').trim(),
      printDescription: metadata.printDescription,
      image: metadata.image,
      hsn,
      uom: first.uom || first.uomType || '',
      uomType: first.uomType || uomTypeOf(first.uom || ''),
      availableQty,
      wspRate,
      wspMissing: wspRate === null,
      wspError: wspRate === null ? 'WSP rate is not configured for this barcode.' : '',
      gstPct,
      taxName,
      gstMode: gstMode || 'cgst_sgst',
    },
  });
}

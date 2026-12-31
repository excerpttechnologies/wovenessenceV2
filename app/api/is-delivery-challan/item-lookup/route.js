import { cashierBarcode, cashierChallanStockChoice } from '@/lib/cashierData';
import { isCashierRole } from '@/lib/roles';
import { storeLineMetadata, barcodeRate } from '@/lib/storeDocumentView';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAnyAction, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { challanSourceFilter } from '@/lib/icBarcodeLookup';
import { escapeRegex } from '@/lib/validate';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { uomTypeOf } from '@/lib/barcodeUnits';
import StoreDeliveryChallan, { DC_STATUS } from '@/models/StoreDeliveryChallan';
import { isValidObjectId } from 'mongoose';
import { barcodeLocked, otherReservation } from '@/lib/deliveryChallanReservations';
import { blockedInterStoreStock } from '@/lib/interStoreStockAvailability';

/* Available source stock and pricing for the non-tax challan form. */
const SCREEN = { screen: SCREENS.IS_DELIVERY_CHALLAN, label: 'inter store delivery challans' };
const json = (d, s = 200) => Response.json(d, { status: s });

/* RSP first (retailPrice, then the rsp field storeLineMetadata reads), then
   the selling-price fallbacks - a row with no RSP at all still needs SOME
   positive rate or the save refuses it. Shared with the save route so the
   displayed RSP is exactly what gets stored. */

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const cashier = isCashierRole(session.role);
  const sp = new URL(req.url).searchParams;
  const barcode = (sp.get('barcode') || '').trim();

  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: sp.get('business'),
    locationId: sp.get('location'),
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  const business = scope.businessId || sp.get('business');
  const location = scope.locationId || sp.get('location');

  if (!barcode) return json({ found: null });

  /* a lookup on an Add form must work for a role that may create but was not
     given Read */
  const denied = await screenDenialAnyAction({
    session, screens: [SCREEN.screen], label: SCREEN.label,
    actions: [PERM.READ, PERM.CREATE], businessId: business,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);
  let ownDc = null;
  const dcId = sp.get('dcId');
  if (isValidObjectId(dcId)) {
    const editDenied = await screenDenialAnyAction({
      session, screens: [SCREEN.screen], label: SCREEN.label,
      actions: [PERM.UPDATE], businessId: business,
    });
    if (!editDenied) ownDc = await StoreDeliveryChallan.exists({
      _id: dcId, businessId: business, locationId: location, postingStage: 'invoice', status: DC_STATUS.PENDING,
    });
  }

  const rx = new RegExp('^\\s*' + escapeRegex(barcode) + '\\s*$', 'i');

  if (!location || !business) return json({ error: 'Select the source company and location.' }, 422);
  const filter = { ...challanSourceFilter({ businessId: business, locationId: location, stockPoint: sp.get('stockPoint') }),
    status: BARCODE_STATUS.IN_STOCK, qtyNum: { $gt: 0 } };
  let rows = await BarcodeLabel.find({ ...filter, $or: [{ barcodeNo: rx }, { barcodeGenerated: rx }] }).sort({ createdAt: 1, _id: 1 }).lean();
  if (cashier) rows = rows.filter(row => cashierBarcode(row.barcodeNo));
  if (!rows.length) {
    rows = await BarcodeLabel.find({ ...filter, itemCode: rx }).sort({ createdAt: 1, _id: 1 }).lean();
    if (cashier) rows = rows.filter(row => cashierBarcode(row.barcodeNo));
    const codes = [...new Set(rows.map(r => r.barcodeNo || r.barcodeGenerated))];
    if (codes.length > 1) {
      const choices = codes.map(code => {
        const locked = otherReservation(rows.filter(row => (row.barcodeNo || row.barcodeGenerated) === code), ownDc?._id);
        return { barcodeNo: code, available: !locked, dcNo: locked?.dcReservation?.dcNo || null };
      });
      const labels = choices.map(({ barcodeNo, dcNo }) => dcNo ? barcodeNo + ' (Locked · ' + dcNo + ')' : barcodeNo);
      return json({ error: 'Choose a barcode: ' + labels.join(', '), choices: codes, stockChoices: choices }, 409);
    }
  }
  const locked = otherReservation(rows, ownDc?._id);
  if (locked) {
    const physicalQty = rows.reduce((sum, row) => sum + (Number(row.qtyNum) || 0), 0);
    const reservedQty = rows.reduce((sum, row) => sum + (row.dcReservation?.qty || 0), 0);
    const conflict = barcodeLocked(locked);
    return json({
      error: conflict.message, code: conflict.code, barcodeNo: conflict.barcodeNo, dcNo: conflict.dcNo,
      reservationStatus: 'Locked', physicalQty, reservedQty, unreservedQty: Math.max(0, physicalQty - reservedQty),
      availableQty: 0,
    }, 409);
  }
  const blocked = await blockedInterStoreStock(rows);
  rows = rows.filter(row => !blocked.has(String(row._id)));
  if (!rows.length) return json({ found: null });

  const first = rows[0];
  const availableQty = Math.round(
    rows.reduce((a, r) => a + (Number(r.qtyNum) || 0), 0) * 100
  ) / 100;
  const reservedQty = Math.round(rows.reduce((sum, row) => sum + (row.dcReservation?.qty || 0), 0) * 100) / 100;

  const hsn = String(first.hsn || first.hsnCode || '').trim();
  const metadata = await storeLineMetadata(cashier ? { ...first, supplierDescription: '' } : first);
  const found = {
    barcodeNo: first.barcodeNo || first.barcodeGenerated || barcode,
    barcodeId: String(first._id),
    ...metadata,
    hsn,
    uom: first.uom || first.uomType || '',
    uomType: first.uomType || uomTypeOf(first.uom || ''),
    availableQty,
    ...(!cashier ? { unitRate: barcodeRate(first), gstPct: 0 } : {}),
  };
  return json({ found: {
    ...(cashier ? cashierChallanStockChoice(found) : found),
    reservationStatus: first.dcReservation?.dcId ? 'Reserved' : 'Available',
    physicalQty: availableQty, reservedQty, unreservedQty: availableQty - reservedQty,
    reservedAgainst: first.dcReservation?.dcNo || null,
  } });
}

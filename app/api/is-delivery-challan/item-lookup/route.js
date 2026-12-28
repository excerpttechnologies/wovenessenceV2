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
    if (codes.length > 1) return json({ error: 'Choose a barcode: ' + codes.join(', '), choices: codes }, 409);
  }
  if (!rows.length) return json({ found: null });

  const first = rows[0];
  const availableQty = Math.round(
    rows.reduce((a, r) => a + (Number(r.qtyNum) || 0), 0) * 100
  ) / 100;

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
  return json({ found: cashier ? cashierChallanStockChoice(found) : found });
}

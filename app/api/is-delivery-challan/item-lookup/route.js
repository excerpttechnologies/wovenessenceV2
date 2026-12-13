import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAnyAction, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { challanSourceFilter } from '@/lib/icBarcodeLookup';
import { escapeRegex } from '@/lib/validate';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';

/* Available source stock and pricing for the non-tax challan form. */
const SCREEN = { screen: SCREENS.IS_DELIVERY_CHALLAN, label: 'inter store delivery challans' };
const json = (d, s = 200) => Response.json(d, { status: s });

/* The price on the BARCODE row. retailPrice is the RSP - lib/itemsSheet.js
   writes one column under both names - and it is what the Inter Company
   lookup uses too (`item.rsp || barcodeRow.retailPrice`). Reading `rsp` /
   `rate` / `saleRate` here returned 0 on every scan, because those live on
   the Item master and this query only reads barcode rows: every Inter Store
   challan was raised at zero value. The rest are fallbacks, in the order the
   other documents fall back. */
const rateOf = (row) => Number(
  row?.retailPrice || row?.rsp || row?.offerPrice || row?.wspPrice
  || row?.dpPrice || row?.purRate || 0
) || 0;

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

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
  let rows = await BarcodeLabel.find({ ...filter, $or: [{ barcodeNo: rx }, { barcodeGenerated: rx }] }).sort({ createdAt: 1 }).lean();
  if (!rows.length) {
    rows = await BarcodeLabel.find({ ...filter, itemCode: rx }).sort({ createdAt: 1 }).lean();
    const codes = [...new Set(rows.map(r => r.barcodeNo || r.barcodeGenerated))];
    if (codes.length > 1) return json({ error: 'Choose a barcode: ' + codes.join(', '), choices: codes }, 409);
  }
  if (!rows.length) return json({ found: null });

  const first = rows[0];
  const availableQty = Math.round(
    rows.reduce((a, r) => a + (Number(r.qtyNum) || 0), 0) * 100
  ) / 100;

  const hsn = String(first.hsn || first.hsnCode || '').trim();
  const unitRate = rateOf(first);


  return json({
    found: {
      barcodeNo: first.barcodeNo || first.barcodeGenerated || barcode,
      barcodeId: String(first._id),
      itemCode: first.itemCode || '',
      itemName: first.printDescription || first.supplierDescription || '',
      hsn,
      uom: first.uom || first.uomType || '',
      availableQty,
      unitRate,
      /* the staff photo on the barcode row, shown as the line thumbnail */
      image: String(first.imageUrl || ''),
      gstPct: 0,
    },
  });
}

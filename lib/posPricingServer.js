import { isValidObjectId } from 'mongoose';
import Item from '@/models/Item';
import { barcodeKey } from './barcodeValue.js';
import { globalContactBusinessFilter } from './contacts.js';
import { InventoryError, loadUnits, shape, unitsByCode } from './inventory.js';
import { stockLocation } from './interStoreStockAvailability.js';
import { applyMasterScope } from './masterDataScope.js';
import { cashierSalePriceMatches, posOfferPrice } from './posPricing.js';
import { AuthzError } from './rbac.js';

export function cashierBarcodeSalePricing(line, units, locationId) {
  const code = line.barcodeNo || line.barcode;
  const unit = units.get(barcodeKey(code));
  if (!unit) throw new InventoryError('BARCODE_NOT_FOUND', 'Rescan the item at the selected location before checkout.', { status: 422 });
  const location = stockLocation(unit);
  if (locationId && location && location !== String(locationId)) {
    throw new InventoryError('BARCODE_WRONG_LOCATION', 'This barcode is unavailable at the selected location.', { status: 409 });
  }
  const { rsp, offerPrice, gst, itemCode } = shape(unit);
  return { rsp, offerPrice: posOfferPrice(rsp, offerPrice), gst, itemCode, code: itemCode, itemId: String(unit._id) };
}

export function assertCashierSalePrice(line, master) {
  if (!master || !cashierSalePriceMatches(line, master)) {
    throw new AuthzError(403, 'The POS price or discount differs from the item master. Remove and scan the item again.', 'CASHIER_PRICE_LOCKED');
  }
}

export async function priceCashierSaleLines(lines, { businessId, locationId, access, locationIds, session }) {
  const sales = lines.filter(line => !line.isReturn);
  const codes = [...new Set(sales.map(line => line.barcodeNo || line.barcode).filter(Boolean))];
  const itemIds = sales.filter(line => !line.barcodeNo && !line.barcode).map(line => line.itemId).filter(isValidObjectId);
  const itemFilter = { _id: { $in: itemIds } };
  const itemBusiness = globalContactBusinessFilter(access);
  if (itemBusiness) itemFilter.businessId = itemBusiness;
  if (itemIds.length) await applyMasterScope(itemFilter, {
    businessId, moduleKey: 'item', locationIds: access.unrestricted ? null : locationIds,
  });
  const [units, items] = await Promise.all([
    loadUnits(codes, { businessId, locationId, session, posSale: true }),
    itemIds.length ? Item.find(itemFilter).select('rsp itemCode').session(session || null).lean() : [],
  ]);
  const byBarcode = unitsByCode(codes, units);
  const byItem = new Map(items.map(item => [String(item._id), {
    rsp: Number(item.rsp ?? 0), offerPrice: undefined, itemCode: item.itemCode || '', code: item.itemCode || '',
  }]));
  return lines.map(line => {
    if (line.isReturn) return line;
    const master = line.barcodeNo || line.barcode
      ? cashierBarcodeSalePricing(line, byBarcode, locationId)
      : byItem.get(String(line.itemId));
    assertCashierSalePrice(line, master);
    const { price, unitRate, discountAmount, discountPctDisplay, ...rest } = line;
    return { ...rest, ...master, rate: master.rsp };
  });
}

import { isValidObjectId } from 'mongoose';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import { Customer } from '@/lib/contacts';
import { round2 } from '@/lib/posRounding';
import {
  DEFAULT_SHIPMENT_DETAILS,
  computeShipmentTotals,
  isInterstatePosSupply,
  validateShipmentInput,
} from '@/lib/posShipping';

/**
 * Authoritative server-side shipment validation & GST calculation for POST/PUT
 * POS invoice endpoints. Resolves intra- vs inter-state GST treatment from the
 * persisted Location/Business and Customer records rather than trusting client tax splits.
 */
export async function resolveServerPosShipment({
  shipping,
  shippingDetails,
  businessId,
  locationId,
  customerId,
  customerSnapshot,
}) {
  if (shipping !== undefined && shipping !== null && shipping !== '') {
    const numShip = Number(shipping);
    if (!Number.isFinite(numShip) || numShip < 0) {
      return { ok: false, error: 'Shipping amount cannot be negative.', code: 'INVALID_SHIPPING' };
    }
  }

  const check = validateShipmentInput(shippingDetails);
  if (!check.ok) return check;

  if (!shippingDetails || !shippingDetails.enabled) {
    const legacy = round2(Math.max(0, Number(shipping || 0)));
    return {
      ok: true,
      shipping: legacy,
      shippingDetails: {
        ...DEFAULT_SHIPMENT_DETAILS,
        enabled: false,
      },
    };
  }

  const [loc, biz, cust] = await Promise.all([
    locationId && isValidObjectId(String(locationId))
      ? CompanyLocation.findById(locationId).select('state gstin').lean()
      : null,
    businessId && isValidObjectId(String(businessId))
      ? Business.findById(businessId).select('state gstin').lean()
      : null,
    customerId && isValidObjectId(String(customerId))
      ? Customer.findById(customerId).select('billingState gstNo').lean()
      : null,
  ]);

  const interstate = isInterstatePosSupply({
    sellerState: loc?.state || biz?.state || '',
    sellerGstin: loc?.gstin || biz?.gstin || '',
    customerState: cust?.billingState || customerSnapshot?.billingState || '',
    customerGstin: cust?.gstNo || customerSnapshot?.gstNo || '',
  });

  const computed = computeShipmentTotals(shippingDetails, { isInterstate: interstate });
  if (!computed.enabled || !(computed.totalAmount > 0)) {
    return {
      ok: false,
      error: 'Enter a valid shipment amount greater than ₹0 when Add Shipment Charges is checked.',
      code: 'INVALID_SHIPPING_AMOUNT',
    };
  }

  return {
    ok: true,
    shipping: computed.totalAmount,
    shippingDetails: computed,
  };
}

import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import GstzenRegistration from '@/models/GstzenRegistration';
import { Customer } from '@/lib/contacts';
import { normalizeGstin } from '@/lib/gstin';
import { stateCodeFromName } from '@/lib/gstLookup';
import { validGstin, indiaDate } from './buildINV01.js';

function site(row, master, gstin) {
  return {
    gstin, legalName: master?.name || row?.name,
    tradeName: master?.businessPrintName || row?.businessPrintName,
    address: row?.addressLine1 || master?.addressLine1,
    address2: row?.addressLine2 || master?.addressLine2,
    city: row?.city || master?.city,
    pin: row?.zipCode || master?.zipCode,
    stateCode: stateCodeFromName(row?.state || master?.state) || gstin.slice(0, 2),
  };
}

export async function loadInvoiceParties(invoice) {
  const [business, source, destination, customer] = await Promise.all([
    Business.findById(invoice.businessId).lean(), CompanyLocation.findById(invoice.locationId).lean(),
    invoice.toLocationId ? CompanyLocation.findById(invoice.toLocationId).lean() : null,
    invoice.customerId && !invoice.toLocationId ? Customer.findOne({ _id: invoice.customerId, contactKind: 'Customer' }).lean() : null,
  ]);
  if (!business || !source || String(source.businessId) !== String(business._id)) throw new Error('Saved selling business and location do not match.');
  const buyerBusiness = destination?.businessId ? await Business.findById(destination.businessId).lean() : null;
  const sellerGstin = normalizeGstin(source.gstin || business.gstin);
  const registration = await GstzenRegistration.findById(sellerGstin).lean();
  const seller = site(source, business, sellerGstin);
  if (registration) {
    const registeredSite = {
      legalName: registration.legalName || seller.legalName, tradeName: registration.tradeName || seller.tradeName,
      address: registration.address || seller.address, city: registration.city || seller.city, pin: registration.pin || seller.pin,
    };
    if (registration.address) seller.address2 = undefined;
    Object.assign(seller, registeredSite);
  }
  const buyerGstin = normalizeGstin(invoice.customerGstn || destination?.gstin || buyerBusiness?.gstin || customer?.gstNo || customer?.gstin);
  const buyer = destination ? site(destination, buyerBusiness, buyerGstin) : site({
    name: customer?.businessName || customer?.companyName || [customer?.firstName, customer?.lastName].filter(Boolean).join(' '),
    addressLine1: customer?.billingAddressLine1,
    addressLine2: customer?.billingAddressLine2,
    city: customer?.billingCity, state: customer?.billingState, zipCode: customer?.billingZipCode,
  }, null, buyerGstin);
  if (invoice.customerName && !buyer.legalName) buyer.legalName = invoice.customerName;
  if (invoice.customerAddress?.trim()) {
    const address = invoice.customerAddress.trim().replace(/\s+/g, ' ');
    const splitAt = address.length > 100 ? address.lastIndexOf(' ', 100) : -1;
    buyer.address = splitAt > 0 ? address.slice(0, splitAt) : address;
    buyer.address2 = splitAt > 0 ? address.slice(splitAt + 1) : undefined;
  }
  const dispatch = site(source, business, sellerGstin);
  const ship = customer?.shippingAddressLine1 && customer.shippingZipCode && customer.shippingCity ? site({
    name: buyer.legalName, addressLine1: customer.shippingAddressLine1, addressLine2: customer.shippingAddressLine2,
    city: customer.shippingCity, state: customer.shippingState, zipCode: customer.shippingZipCode,
  }, null, '') : undefined;
  return { seller, buyer, registration, dispatch: dispatch.pin !== seller.pin || dispatch.address !== seller.address ? dispatch : undefined, ship };
}

export async function loadSalesReturnParties(salesReturn) {
  const whBizId = salesReturn.businessId;
  const whLocId = salesReturn.locationId;
  const retLocId = salesReturn.returningLocationId || salesReturn.fromLocationId;
  const [whBiz, whLoc, retLoc] = await Promise.all([
    whBizId ? Business.findById(whBizId).lean() : null,
    whLocId ? CompanyLocation.findById(whLocId).lean() : null,
    retLocId ? CompanyLocation.findById(retLocId).lean() : null,
  ]);
  if (!whBiz || !whLoc || String(whLoc.businessId) !== String(whBiz._id)) {
    throw new Error('Saved Warehouse business and location do not match.');
  }
  const retBizId = salesReturn.returningBusinessId || retLoc?.businessId;
  const retBiz = retBizId ? await Business.findById(retBizId).lean() : null;
  if (!retLoc && !retBiz) {
    throw new Error('Returning branch business and location are missing.');
  }
  const sellerGstin = normalizeGstin(whLoc.gstin || whBiz.gstin);
  const registration = sellerGstin ? await GstzenRegistration.findById(sellerGstin).lean() : null;
  const seller = site(whLoc, whBiz, sellerGstin);
  if (registration) {
    const registeredSite = {
      legalName: registration.legalName || seller.legalName,
      tradeName: registration.tradeName || seller.tradeName,
      address: registration.address || seller.address,
      city: registration.city || seller.city,
      pin: registration.pin || seller.pin,
    };
    if (registration.address) seller.address2 = undefined;
    Object.assign(seller, registeredSite);
  }
  const buyerGstin = normalizeGstin(retLoc?.gstin || retBiz?.gstin);
  const buyer = site(retLoc, retBiz, buyerGstin);
  const dispatch = site(whLoc, whBiz, sellerGstin);
  return {
    seller,
    buyer,
    registration,
    dispatch: dispatch.pin !== seller.pin || dispatch.address !== seller.address ? dispatch : undefined,
    ship: undefined,
  };
}

export function transportDetails(input = {}) {
  const TransMode = String(input.mode || '');
  if (!['1', '2', '3', '4'].includes(TransMode)) throw new Error('Enter a supported transport mode.');
  const Distance = Number(input.distance);
  if (!Number.isInteger(Distance) || Distance < 1 || Distance > 4000) throw new Error('Enter a transport distance from 1 to 4000 km.');
  const TransId = normalizeGstin(input.transporterId);
  const TransName = String(input.transporterName || '').trim();
  if (TransId && (!validGstin(TransId) && !/^[0-9]{2}[A-Z0-9]{13}$/.test(TransId) || !TransName)) throw new Error('Enter a valid transporter ID and name.');
  const VehNo = String(input.vehicleNo || '').trim().toUpperCase().replace(/\s+/g, '');
  const VehType = String(input.vehicleType || '');
  if (TransMode === '1' && (!/^[A-Z0-9]{6,12}$/.test(VehNo) || !['R', 'O'].includes(VehType))) throw new Error('Enter the road vehicle number and type.');
  const TransDocNo = String(input.documentNo || '').trim();
  const docDate = String(input.documentDate || '');
  if ((TransMode !== '1' || TransDocNo || docDate) && (!TransDocNo || TransDocNo.length > 15 || !/^\d{4}-\d{2}-\d{2}$/.test(docDate) || !Number.isFinite(Date.parse(docDate)))) {
    throw new Error('Enter a valid transport document number and date.');
  }
  return { TransMode, Distance, ...(TransId ? { TransId, TransName } : {}),
    ...(VehNo && TransMode === '1' ? { VehNo, VehType } : {}),
    ...(docDate ? { TransDocNo, TransDocDt: indiaDate(docDate) } : {}),
  };
}

export function standalonePayload({ SellerDtls: s, BuyerDtls: b, DispDtls, ShipDtls, DocDtls: d, ValDtls: v, ItemList, EwbDtls: t }) {
  const from = DispDtls || s;
  const to = ShipDtls || b;
  return {
    supplyType: 'O', subSupplyType: '1', docType: d.Typ, docNo: d.No, docDate: d.Dt,
    fromGstin: s.Gstin, fromTrdName: s.TrdNm || s.LglNm, fromAddr1: from.Addr1, fromAddr2: from.Addr2,
    fromPlace: from.Loc, fromPincode: from.Pin, fromStateCode: Number(s.Stcd), actFromStateCode: Number(from.Stcd),
    toGstin: b.Gstin, toTrdName: b.TrdNm || b.LglNm, toAddr1: to.Addr1, toAddr2: to.Addr2,
    toPlace: to.Loc, toPincode: to.Pin, toStateCode: Number(b.Stcd), actToStateCode: Number(to.Stcd),
    transactionType: DispDtls && ShipDtls ? 4 : DispDtls ? 3 : ShipDtls ? 2 : 1,
    totalValue: v.AssVal, cgstValue: v.CgstVal, sgstValue: v.SgstVal, igstValue: v.IgstVal, totInvValue: v.TotInvVal,
    otherValue: v.RndOffAmt, transMode: t.TransMode, transDistance: String(t.Distance), transporterId: t.TransId || '',
    transporterName: t.TransName || '', transDocNo: t.TransDocNo || '', transDocDate: t.TransDocDt || '',
    vehicleNo: t.VehNo || '', vehicleType: t.VehType || '',
    itemList: ItemList.map(line => ({
      productName: line.PrdDesc, hsnCode: Number(line.HsnCd), quantity: line.Qty, qtyUnit: line.Unit,
      taxableAmount: line.AssAmt, cgstRate: line.CgstAmt ? line.GstRt / 2 : 0,
      sgstRate: line.SgstAmt ? line.GstRt / 2 : 0, igstRate: line.IgstAmt ? line.GstRt : 0,
    })),
  };
}

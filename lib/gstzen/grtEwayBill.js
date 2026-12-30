import { randomUUID } from 'node:crypto';
import Grt from '@/models/Grt';
import GstzenRegistration from '@/models/GstzenRegistration';
import { loadGrtPrintData } from '@/lib/grtPrintData';
import { normalizeGstin } from '@/lib/gstin';
import { stateCodeFromName } from '@/lib/gstLookup';
import { r2 } from '@/lib/storeSell';
import { gstzenConfig } from './config.js';
import { GstzenError, gstzenRequest, providerRejection } from './client.js';
import { readEwbResponse } from './responses.js';
import { indiaDate, validGstin, gstUqc } from './buildINV01.js';
import { transportDetails } from './invoiceMapper.js';

/* Standalone E-Way Bill for Goods Return Notes.

   A GRT moves goods OUT of this company back to the original supplier, so the
   NIC mapping is Outward (O) / Others (8) / Delivery Challan (CHL) with
   subSupplyDesc "Purchase Return" - "Sales Return" (7) is inward-only and a
   purchase return is never a Sale Supply (1) or a Tax Invoice. GSTZen's
   /~gstzen/a/ewbapi/generate/ endpoint takes the flat ewbapi format directly,
   so no IRN / e-invoice payload is built or required. */

const issued = ['GENERATED', 'RECONCILIATION_REQUIRED'];
const text = (value) => String(value ?? '').trim();

function siteFromParcel(party, gstin, stateCode) {
  const [address, address2] = party?.addressLines || [];
  return {
    gstin,
    legalName: text(party?.name),
    address: text(address),
    address2: text(address2) || undefined,
    city: text(party?.city),
    pin: text(party?.zipCode),
    state: text(party?.state),
    stateCode,
  };
}

/* Resolve dispatch (us) and consignee (supplier) parties for the E-Way Bill.
   Reuses loadGrtPrintData so the supplier/dispatch resolution is identical to
   the printed GRT - no second supplier lookup to drift out of sync. */
export async function loadGrtEwbContext(grt) {
  const print = await loadGrtPrintData(grt);
  const sellerGstin = normalizeGstin(print.parcel?.sender?.gstin || '');
  if (!validGstin(sellerGstin)) {
    throw new GstzenError('The dispatching business/location has no valid GSTIN. Set it before generating an E-Way Bill.');
  }
  const registration = await GstzenRegistration.findById(sellerGstin).lean();

  const sender = print.parcel.sender;
  const recipient = print.parcel.recipient;
  const sellerStateCode = stateCodeFromName(sender.state) || sellerGstin.slice(0, 2);
  const seller = siteFromParcel(sender, sellerGstin, sellerStateCode);
  if (registration) {
    if (registration.legalName) seller.legalName = registration.legalName;
    if (registration.tradeName) seller.tradeName = registration.tradeName;
    if (registration.address) { seller.address = registration.address; seller.address2 = undefined; }
    if (registration.city) seller.city = registration.city;
    if (registration.pin) seller.pin = registration.pin;
  }

  const buyerGstin = normalizeGstin(recipient?.gstin || '');
  const buyerRegistered = validGstin(buyerGstin);
  const buyer = siteFromParcel(
    recipient,
    buyerRegistered ? buyerGstin : 'URP',
    stateCodeFromName(recipient?.state) || (buyerRegistered ? buyerGstin.slice(0, 2) : ''),
  );
  if (!buyer.stateCode) throw new GstzenError('The supplier state is missing, so the E-Way Bill state code cannot be determined.');

  return { seller, buyer, sellerGstin, registration, dispatch: seller, printContact: sender.phone };
}

function grtLines(grt, intraState) {
  const items = Array.isArray(grt.items) ? grt.items : [];
  if (!items.length) throw new GstzenError('The GRT has no line items.');
  return items.map((item, index) => {
    const label = 'Item ' + (index + 1);
    const hsn = text(item.hsn || item.hsnCode);
    if (!/^(\d{4}|\d{6}|\d{8})$/.test(hsn)) throw new GstzenError(label + ' has a missing or invalid HSN code.');
    const unit = gstUqc(item.uom || item.uomType);
    if (!unit) throw new GstzenError(label + ' has an unsupported unit of measure ("' + text(item.uom || item.uomType) + '").');
    const qty = Number(item.qty ?? item.qtyNum);
    if (!Number.isFinite(qty) || qty <= 0) throw new GstzenError(label + ' has an invalid quantity.');
    const rate = Number(item.finalNet ?? item.purRate);
    if (!Number.isFinite(rate) || rate < 0) throw new GstzenError(label + ' has an invalid taxable rate.');
    const gstPct = Number(item.gst);
    if (!Number.isFinite(gstPct) || gstPct < 0 || gstPct > 100) throw new GstzenError(label + ' has an invalid GST rate.');
    const taxableAmount = r2(rate * qty);
    const description = text(item.supplierDescription || item.printDescription || item.itemName || item.designNo);
    if (!description) throw new GstzenError(label + ' has no description for the E-Way Bill.');
    return {
      productName: description.slice(0, 100),
      productDesc: description.slice(0, 300),
      hsnCode: Number(hsn),
      quantity: qty,
      qtyUnit: unit,
      taxableAmount,
      cgstRate: intraState ? gstPct / 2 : 0,
      sgstRate: intraState ? gstPct / 2 : 0,
      igstRate: intraState ? 0 : gstPct,
      cessRate: 0,
      cessNonadvol: 0,
    };
  });
}

/* Flat /~gstzen/a/ewbapi/generate/ payload - the same shape standalonePayload
   produces for sales invoices, with the purchase-return transaction mapping. */
export function buildGrtEwbPayload(grt, ctx, transport) {
  const docNo = text(grt.grtNo);
  if (!docNo || docNo.length > 16) throw new GstzenError('The GRT number is missing or too long for an E-Way Bill document number.');
  const { seller, buyer, dispatch } = ctx;
  if (!/^\d{6}$/.test(text(seller.pin))) throw new GstzenError('The dispatching PIN code is invalid.');
  if (!/^\d{6}$/.test(text(buyer.pin))) throw new GstzenError('The supplier PIN code is invalid.');
  if (!seller.address || !seller.city || !buyer.address || !buyer.city) {
    throw new GstzenError('Dispatch or supplier address details are incomplete for the E-Way Bill.');
  }

  const intraState = seller.stateCode === buyer.stateCode;
  const itemList = grtLines(grt, intraState);
  const sum = (key) => r2(itemList.reduce((total, line) => total + line[key], 0));
  const taxable = sum('taxableAmount');
  const gstAmount = r2(itemList.reduce((total, line) => total + r2(line.taxableAmount * (intraState ? line.cgstRate + line.sgstRate : line.igstRate) / 100), 0));
  const netAmount = r2(taxable + gstAmount);

  /* The GRT header totals are the finalized statutory values - verify the item
     math reconciles instead of silently substituting recomputed numbers. */
  if (grt.taxable != null && Number.isFinite(Number(grt.taxable)) && r2(Number(grt.taxable)) !== taxable) {
    throw new GstzenError('GRT taxable total (' + grt.taxable + ') does not match the item calculation (' + taxable + '). Correct the GRT before generating the E-Way Bill.');
  }
  if (grt.gst != null && Number.isFinite(Number(grt.gst)) && Math.abs(r2(Number(grt.gst)) - gstAmount) > 0.5) {
    throw new GstzenError('GRT GST total (' + grt.gst + ') does not match the item calculation (' + gstAmount + '). Correct the GRT before generating the E-Way Bill.');
  }
  if (grt.netAmount != null && Number.isFinite(Number(grt.netAmount)) && Math.abs(r2(Number(grt.netAmount)) - netAmount) > 0.5) {
    throw new GstzenError('GRT net total (' + grt.netAmount + ') does not match taxable + GST (' + netAmount + '). Correct the GRT before generating the E-Way Bill.');
  }

  const docDate = indiaDate(grt.grtDate || grt.createdAt);
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(docDate)) throw new GstzenError('The GRT date is missing.');

  return {
    supplyType: 'O',
    subSupplyType: '8',
    subSupplyDesc: 'Purchase Return',
    docType: 'CHL',
    docNo,
    docDate,
    fromGstin: seller.gstin,
    fromTrdName: text(seller.tradeName || seller.legalName).slice(0, 100),
    fromAddr1: seller.address.slice(0, 100),
    ...(seller.address2 ? { fromAddr2: seller.address2.slice(0, 100) } : {}),
    fromPlace: seller.city.slice(0, 50),
    fromPincode: Number(seller.pin),
    fromStateCode: Number(seller.stateCode),
    actFromStateCode: Number(dispatch.stateCode || seller.stateCode),
    toGstin: buyer.gstin,
    toTrdName: text(buyer.legalName).slice(0, 100),
    toAddr1: buyer.address.slice(0, 100),
    ...(buyer.address2 ? { toAddr2: buyer.address2.slice(0, 100) } : {}),
    toPlace: buyer.city.slice(0, 50),
    toPincode: Number(buyer.pin),
    toStateCode: Number(buyer.stateCode),
    actToStateCode: Number(buyer.stateCode),
    transactionType: 1,
    totalValue: taxable,
    cgstValue: intraState ? r2(itemList.reduce((t, l) => t + r2(l.taxableAmount * l.cgstRate / 100), 0)) : 0,
    sgstValue: intraState ? r2(itemList.reduce((t, l) => t + r2(l.taxableAmount * l.sgstRate / 100), 0)) : 0,
    igstValue: intraState ? 0 : r2(itemList.reduce((t, l) => t + r2(l.taxableAmount * l.igstRate / 100), 0)),
    totInvValue: netAmount,
    otherValue: 0,
    transMode: transport.TransMode,
    transDistance: String(transport.Distance),
    transporterId: transport.TransId || '',
    transporterName: transport.TransName || '',
    transDocNo: transport.TransDocNo || '',
    transDocDate: transport.TransDocDt || '',
    vehicleNo: transport.VehNo || '',
    vehicleType: transport.VehType || '',
    itemList,
  };
}

export function grtEwbReadiness(grt) {
  let config;
  try {
    config = gstzenConfig();
  } catch (err) {
    return { enabled: false, environment: '', tokenConfigured: false, registrationEnabled: false, blockedReason: err.message };
  }
  const base = { enabled: config.enabled, environment: config.environment, tokenConfigured: Boolean(config.token) };
  if (!config.enabled) {
    const flag = config.environment === 'production' ? 'GSTZEN_ENABLED and GSTZEN_PRODUCTION_ENABLED' : 'GSTZEN_ENABLED';
    return { ...base, registrationEnabled: false, blockedReason: `GSTZen is disabled on the server (${flag}).` };
  }
  if (!config.token) {
    const tokenKey = config.environment === 'production' ? 'GSTZEN_PRODUCTION_API_TOKEN' : 'GSTZEN_API_TOKEN';
    return { ...base, registrationEnabled: false, blockedReason: `Missing GSTZen API token (${tokenKey}) in server environment.` };
  }
  return { ...base, registrationEnabled: true, blockedReason: '' };
}

/* Generate (or retry a failed) standalone E-Way Bill for one GRT. Serialized
   by gstzen.lock so repeated clicks / retries cannot double-submit; an
   already-GENERATED bill is refused before any provider call. */
export async function generateGrtEwayBill(id, { transport, actor = '' } = {}) {
  const config = gstzenConfig();
  if (!config.enabled) throw new GstzenError('GSTZen is disabled.');
  // MongoDB cannot $set dotted fields inside an explicit null subdocument
  // (e.g. legacy/new GRT rows saved with `gstzen: null` or `ewayBill: null`).
  await Grt.updateOne({ _id: id, gstzen: null }, { $unset: { gstzen: 1 } });
  await Grt.updateOne({ _id: id, ewayBill: null }, { $unset: { ewayBill: 1 } });
  const lock = randomUUID();
  const now = new Date();
  const grt = await Grt.findOneAndUpdate({
    _id: id,
    'gstzen.lock': { $exists: false },
    'ewayBill.status': { $nin: issued },
  }, {
    $set: { 'gstzen.lock': lock, 'gstzen.leaseUntil': new Date(+now + config.timeout * 4 + 60000) },
  }, { new: true }).lean();
  if (!grt) {
    const existing = await Grt.findById(id).select('ewayBill.status gstzen.lock').lean();
    if (existing?.ewayBill?.status === 'GENERATED') {
      throw new GstzenError('An E-Way Bill is already generated for this GRT.', 'RECONCILIATION_REQUIRED');
    }
    if (existing?.ewayBill?.status === 'RECONCILIATION_REQUIRED') {
      throw new GstzenError('This E-Way Bill needs reconciliation with GSTZen before it can be retried.', 'RECONCILIATION_REQUIRED');
    }
    if (existing?.gstzen?.lock) throw new GstzenError('A GSTZen operation is already in progress.', 'RECONCILIATION_REQUIRED');
    throw new GstzenError('GRT does not exist.');
  }

  const filter = { _id: id, 'gstzen.lock': lock };
  const patch = {};
  let failure;
  try {
    const ctx = await loadGrtEwbContext(grt);
    if (grt.gstzen?.sellerGstin && grt.gstzen.sellerGstin !== ctx.sellerGstin) {
      throw new GstzenError('The seller GSTIN changed after the first request.');
    }
    if (!ctx.registration?.enabled) {
      throw new GstzenError('Enable GSTZen for seller GSTIN ' + ctx.sellerGstin + ' in Settings → GSTZen.');
    }
    if (ctx.registration.autoEwayBill === false) {
      throw new GstzenError('Automatic E-Way Bill generation is disabled for this GSTIN in Settings → GSTZen.');
    }
    const ewbTransport = transportDetails(transport || grt.gstzen?.transport || {});
    const payload = buildGrtEwbPayload(grt, ctx, ewbTransport);
    const result = await gstzenRequest('standaloneEwb', { data: payload, sellerGstin: ctx.sellerGstin });
    if (!result || result.status === 'ERR' || result.errorDetails) throw providerRejection(result || {});
    patch.ewayBill = {
      status: 'GENERATED', required: true, generatedAt: new Date(),
      ...readEwbResponse(result),
    };
    patch['gstzen.environment'] = config.environment;
    patch['gstzen.sellerGstin'] = ctx.sellerGstin;
    patch['gstzen.lastRequestAt'] = new Date();
    if (transport) patch['gstzen.transport'] = transport;
  } catch (error) {
    failure = error;
    const kind = error.kind || 'FAILED';
    patch.ewayBill = {
      ...(grt.ewayBill || {}), status: kind === 'RETRY' ? 'PENDING' : kind,
      required: true,
      errorCode: error.code || '', errorMessage: error.message,
      retryCount: (grt.ewayBill?.retryCount || 0) + 1,
      ...(error.ewbNo ? { ewbNo: error.ewbNo } : {}),
    };
  } finally {
    const update = {
      $unset: { 'gstzen.lock': 1, 'gstzen.leaseUntil': 1 },
      $set: patch,
      $push: { 'gstzen.audit': { at: new Date(), operation: 'standaloneEwb', actor, status: patch.ewayBill?.status } },
    };
    await Grt.updateOne(filter, update);
  }
  if (failure) throw failure;
  return { ok: true };
}

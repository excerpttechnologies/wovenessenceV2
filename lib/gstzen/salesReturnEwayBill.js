import { randomUUID } from 'node:crypto';
import { isValidObjectId } from 'mongoose';
import StoreSalesReturn from '@/models/StoreSalesReturn';
import StoreDeliveryChallan from '@/models/StoreDeliveryChallan';
import User from '@/models/User';
import { stateCodeFromName } from '@/lib/gstLookup';
import { r2 } from '@/lib/storeSell';
import { gstzenConfig, sandboxGstinProblem } from './config.js';
import { GstzenError, gstzenRequest, providerRejection } from './client.js';
import { indiaDate, validGstin, gstUqc } from './buildINV01.js';
import { loadSalesReturnParties, transportDetails } from './invoiceMapper.js';
import { readEwbResponse } from './responses.js';
import { salesReturnEinvoiceEligibilityError } from './salesReturnEinvoice.js';

/* Standalone E-Way Bill service for Warehouse Sales Returns.

   CRITICAL PHYSICAL MOVEMENT DIRECTION:
   Unlike a forward Sales Invoice (Warehouse -> Branch), a Sales Return moves
   goods physically from the Returning Branch BACK to TEMPLE FABRICS WAREHOUSE.

   NIC E-Way Bill master-code mapping for Sales Return (inward return):
     supplyType    = "I"   (Inward to Warehouse)
     subSupplyType = "7"   (Sales Return)
     subSupplyDesc = "Sales Return"
     docType       = "CHL" (Delivery Challan — NIC rejects "CNT" for E-Way Bill)
     fromGstin     = Returning Branch GSTIN
     toGstin       = TEMPLE FABRICS WAREHOUSE GSTIN
     gstin header  = TEMPLE FABRICS WAREHOUSE GSTIN (GSTZen account holder)

   Existing GSTZen client, transport validation, response parsing, lock model,
   and audit log are reused directly — never auto-generated on SR creation. */

const ISSUED_STATUSES = ['GENERATED', 'RECONCILIATION_REQUIRED'];
const text = (v) => String(v ?? '').trim();

export const EWB_CANCEL_REASONS = {
  1: 'Duplicate',
  2: 'Order Cancelled',
  3: 'Data Entry Mistake',
  4: 'Others',
};

function normalizeSite(site, fallbackLabel) {
  const gstin = text(site?.gstin);
  const stateCode = text(site?.stateCode) || (validGstin(gstin) ? gstin.slice(0, 2) : '');
  return {
    gstin,
    legalName: text(site?.legalName || fallbackLabel),
    tradeName: text(site?.tradeName || site?.legalName || fallbackLabel),
    address: text(site?.address),
    address2: text(site?.address2),
    city: text(site?.city),
    pin: text(site?.pin),
    state: text(site?.state),
    stateCode,
  };
}

function addressOverrideChanged(base, override) {
  if (!override) return false;
  const addr1 = text(override.addressLine1 || override.address);
  const addr2 = text(override.addressLine2 || override.address2);
  const city = text(override.city);
  const pin = text(override.zipCode || override.pin);
  if (!addr1 && !city && !pin) return false;
  return (
    (addr1 && addr1.toUpperCase() !== base.address.toUpperCase())
    || (addr2 && addr2.toUpperCase() !== base.address2.toUpperCase())
    || (city && city.toUpperCase() !== base.city.toUpperCase())
    || (pin && pin !== base.pin)
  );
}

function applyAddressOverride(base, override, label) {
  if (!addressOverrideChanged(base, override)) return { site: base, overridden: false };
  const address = text(override.addressLine1 || override.address || base.address);
  const address2 = text(override.addressLine2 || override.address2);
  const city = text(override.city || base.city);
  const pin = text(override.zipCode || override.pin || base.pin);
  const state = text(override.state || base.state);
  const stateCode = stateCodeFromName(state) || text(override.stateCode) || base.stateCode;
  if (!address || !city || !/^\d{6}$/.test(pin) || !/^(0[1-9]|[12][0-9]|3[0-8]|97)$/.test(stateCode)) {
    throw new GstzenError(`${label} address requires a valid address, city, 6-digit PIN code, and state.`);
  }
  return {
    site: { ...base, address, address2, city, pin, state, stateCode },
    overridden: true,
  };
}

export async function loadLinkedRdcEwayBills(sr) {
  const rdcIds = [
    ...new Set([
      ...(sr?.returnDeliveryChallanId ? [String(sr.returnDeliveryChallanId)] : []),
      ...(Array.isArray(sr?.returnDeliveryChallanIds) ? sr.returnDeliveryChallanIds.map(String) : []),
    ].filter(isValidObjectId)),
  ];
  if (!rdcIds.length) return { rdcCount: 0, rdcNos: [], existingRdcEwayBills: [] };
  const rdcs = await StoreDeliveryChallan.find({ _id: { $in: rdcIds } })
    .select('_id dcNo dcDate receivingStatus ewayBill')
    .lean();
  const rdcNos = rdcs.map((d) => text(d.dcNo)).filter(Boolean);
  const existingRdcEwayBills = rdcs
    .filter((d) => d.ewayBill?.status === 'GENERATED' && d.ewayBill?.ewbNo)
    .map((d) => ({
      rdcId: String(d._id),
      dcNo: d.dcNo || '',
      ewbNo: String(d.ewayBill.ewbNo),
      generatedAt: d.ewayBill.generatedAt || null,
      validTill: d.ewayBill.validTill || null,
    }));
  return { rdcCount: rdcs.length, rdcNos, existingRdcEwayBills };
}

export function salesReturnEwbApplicability(sr, parties, rdcInfo = null) {
  const baseErr = salesReturnEinvoiceEligibilityError(sr);
  if (baseErr) {
    return { applicable: false, required: false, reason: baseErr, physicalMovement: false, thresholdExceeded: false, sameGstin: false };
  }
  const from = parties?.buyer || {};
  const to = parties?.seller || {};
  const fromState = text(from.stateCode) || (validGstin(from.gstin) ? from.gstin.slice(0, 2) : '');
  const toState = text(to.stateCode) || (validGstin(to.gstin) ? to.gstin.slice(0, 2) : '');
  const interstate = Boolean(fromState && toState && fromState !== toState);
  const sameGstin = Boolean(from.gstin && to.gstin && from.gstin === to.gstin);
  const physicalMovement = Boolean(
    sr.physicalStockViaRdc
    || sr.returnDeliveryChallanId
    || (Array.isArray(sr.returnDeliveryChallanIds) && sr.returnDeliveryChallanIds.length)
  );
  const consignmentValue = r2(Number(sr.netValue || 0) - Number(sr.roundOff || 0));
  const thresholdExceeded = consignmentValue > 50000;
  const standardRule = interstate || (fromState === '29' && toState === '29');

  if (!physicalMovement) {
    return {
      applicable: false,
      required: false,
      physicalMovement: false,
      interstate,
      sameGstin,
      consignmentValue,
      thresholdExceeded,
      reason: 'No physical goods movement is linked to this Credit Note (no RDC reference). E-Way Bill is not required for financial-only Credit Notes.',
    };
  }
  if (rdcInfo?.existingRdcEwayBills?.length) {
    const list = rdcInfo.existingRdcEwayBills.map((x) => `${x.dcNo}: ${x.ewbNo}`).join(', ');
    return {
      applicable: false,
      required: false,
      physicalMovement: true,
      interstate,
      sameGstin,
      consignmentValue,
      thresholdExceeded,
      existingRdcEwb: true,
      reason: `An active E-Way Bill already exists on linked RDC (${list}). Reference/reuse it instead of generating a duplicate.`,
    };
  }
  if (sameGstin) {
    return {
      applicable: true,
      required: false,
      physicalMovement: true,
      interstate,
      sameGstin: true,
      consignmentValue,
      thresholdExceeded,
      reason: 'Same-GSTIN internal branch transfer — review state rules before generating an E-Way Bill.',
    };
  }
  if (thresholdExceeded && standardRule) {
    return {
      applicable: true,
      required: true,
      physicalMovement: true,
      interstate,
      sameGstin: false,
      consignmentValue,
      thresholdExceeded: true,
      reason: `Physical return consignment value (₹${consignmentValue.toFixed(2)}) exceeds ₹50,000 for ${interstate ? 'inter-state' : 'Karnataka intra-state'} movement. E-Way Bill is required.`,
    };
  }
  if (thresholdExceeded) {
    return {
      applicable: true,
      required: false,
      needsReview: true,
      physicalMovement: true,
      interstate,
      sameGstin: false,
      consignmentValue,
      thresholdExceeded: true,
      reason: `Consignment exceeds ₹50,000 — verify state-specific E-Way Bill threshold rules before generating.`,
    };
  }
  return {
    applicable: true,
    required: false,
    physicalMovement: true,
    interstate,
    sameGstin: false,
    consignmentValue,
    thresholdExceeded: false,
    reason: `Consignment value (₹${consignmentValue.toFixed(2)}) is within ₹50,000 — E-Way Bill is optional unless mandated for this movement.`,
  };
}

export async function loadSalesReturnEwbContext(sr) {
  const parties = await loadSalesReturnParties(sr);
  const rdcInfo = await loadLinkedRdcEwayBills(sr);
  const warehouse = normalizeSite(parties.seller, 'TEMPLE FABRICS WAREHOUSE');
  const returningBranch = normalizeSite(parties.buyer, 'Returning Branch');
  const warehouseGstin = warehouse.gstin;
  if (!validGstin(warehouseGstin)) {
    throw new GstzenError('Warehouse (recipient) GSTIN is missing or invalid.');
  }
  if (!validGstin(returningBranch.gstin)) {
    throw new GstzenError('Returning branch (dispatcher) GSTIN is missing or invalid.');
  }
  return {
    warehouse,
    returningBranch,
    warehouseGstin,
    registration: parties.registration,
    parties,
    rdcInfo,
  };
}

export function buildSalesReturnEwbPayload(sr, ctx, transport, { dispatchFrom, shipTo } = {}) {
  const baseErr = salesReturnEinvoiceEligibilityError(sr);
  if (baseErr) throw new GstzenError(baseErr);

  const docNo = text(sr.returnNo);
  if (!docNo || docNo.length > 16) {
    throw new GstzenError('Sales Return number is missing or exceeds 16 characters required for E-Way Bill.');
  }
  const docDate = indiaDate(sr.returnDate);
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(docDate)) {
    throw new GstzenError('Sales Return date is missing or invalid.');
  }

  const fromBase = ctx.returningBranch;
  const toBase = ctx.warehouse;
  const fromApplied = applyAddressOverride(fromBase, dispatchFrom, 'Dispatch From');
  const toApplied = applyAddressOverride(toBase, shipTo, 'Ship To');
  const from = fromApplied.site;
  const to = toApplied.site;

  if (!/^\d{6}$/.test(from.pin)) throw new GstzenError('Returning Branch (Dispatch From) PIN code must be 6 digits.');
  if (!/^\d{6}$/.test(to.pin)) throw new GstzenError('Warehouse (Ship To) PIN code must be 6 digits.');
  if (!from.address || !from.city || !to.address || !to.city) {
    throw new GstzenError('Returning Branch or Warehouse address details are incomplete for the E-Way Bill.');
  }

  const intraState = fromBase.stateCode === toBase.stateCode;
  const items = Array.isArray(sr.items) ? sr.items : [];
  if (!items.length) throw new GstzenError('Sales Return has no items.');

  const itemList = items.map((line, index) => {
    const label = `Item ${index + 1}`;
    const hsn = text(line.hsn || line.hsnCode);
    if (!/^(\d{4}|\d{6}|\d{8})$/.test(hsn)) {
      throw new GstzenError(`${label} (${line.barcodeNo || ''}) has a missing or invalid HSN code.`);
    }
    const unit = gstUqc(line.uom || line.unit);
    if (!unit) {
      throw new GstzenError(`${label} has an unsupported unit of measure ("${text(line.uom || line.unit)}").`);
    }
    const qty = Number(line.qty ?? line.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new GstzenError(`${label} has an invalid returned quantity.`);
    }
    const taxableAmount = r2(Number(line.beforeTax ?? line.taxableAmount ?? line.taxableValue ?? 0));
    if (!Number.isFinite(taxableAmount) || taxableAmount < 0) {
      throw new GstzenError(`${label} has an invalid taxable value.`);
    }
    const gstPct = Number(line.gstPct ?? line.gstRate ?? 0);
    if (!Number.isFinite(gstPct) || gstPct < 0 || gstPct > 100) {
      throw new GstzenError(`${label} has an invalid GST rate.`);
    }
    const desc = text(line.printDescription || line.itemName || line.itemCode || line.barcodeNo || 'Returned Goods');
    return {
      productName: desc.slice(0, 100),
      productDesc: desc.slice(0, 300),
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

  const totalValue = r2(itemList.reduce((sum, l) => sum + l.taxableAmount, 0));
  const cgstValue = r2(items.reduce((sum, l) => sum + Number(l.cgst || 0), 0));
  const sgstValue = r2(items.reduce((sum, l) => sum + Number(l.sgst || 0), 0));
  const igstValue = r2(items.reduce((sum, l) => sum + Number(l.igst || 0), 0));
  const otherValue = r2(Number(sr.roundOff || 0));
  const totInvValue = r2(Number(sr.netValue || 0));

  if (r2(Number(sr.taxableValue || 0)) !== totalValue) {
    throw new GstzenError(`Saved taxable value (${sr.taxableValue}) does not match item sum (${totalValue}).`);
  }
  if (Math.abs(r2(totalValue + cgstValue + sgstValue + igstValue + otherValue) - totInvValue) > 0.05) {
    throw new GstzenError(`Saved net value (${totInvValue}) does not reconcile with taxable + GST + round off.`);
  }

  const transactionType = fromApplied.overridden && toApplied.overridden
    ? 4
    : fromApplied.overridden
      ? 3
      : toApplied.overridden
        ? 2
        : 1;

  return {
    supplyType: 'I',
    subSupplyType: '7',
    subSupplyDesc: 'Sales Return',
    docType: 'CHL',
    docNo,
    docDate,
    fromGstin: fromBase.gstin,
    fromTrdName: text(fromBase.tradeName || fromBase.legalName).slice(0, 100),
    fromAddr1: from.address.slice(0, 100),
    ...(from.address2 ? { fromAddr2: from.address2.slice(0, 100) } : {}),
    fromPlace: from.city.slice(0, 50),
    fromPincode: Number(from.pin),
    fromStateCode: Number(fromBase.stateCode),
    actFromStateCode: Number(from.stateCode),
    toGstin: toBase.gstin,
    toTrdName: text(toBase.tradeName || toBase.legalName).slice(0, 100),
    toAddr1: to.address.slice(0, 100),
    ...(to.address2 ? { toAddr2: to.address2.slice(0, 100) } : {}),
    toPlace: to.city.slice(0, 50),
    toPincode: Number(to.pin),
    toStateCode: Number(toBase.stateCode),
    actToStateCode: Number(to.stateCode),
    transactionType,
    totalValue,
    cgstValue,
    sgstValue,
    igstValue,
    otherValue,
    totInvValue,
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

export async function salesReturnEwbSummary(sr) {
  const { gstzen, ewayBill } = sr || {};
  let generatedBy = text(ewayBill?.generatedBy);
  if (!generatedBy) {
    const lastGen = [...(gstzen?.audit || [])].reverse()
      .find((e) => ['salesReturnEwb', 'linkRdcEwb'].includes(e.operation));
    if (lastGen?.actor && isValidObjectId(lastGen.actor)) {
      const user = await User.findById(lastGen.actor).select('name email').lean().catch(() => null);
      generatedBy = user?.name || user?.email || '';
    } else if (lastGen?.actor) {
      generatedBy = String(lastGen.actor);
    }
  }
  return {
    environment: gstzen?.environment || '',
    processing: Boolean(gstzen?.lock),
    transport: gstzen?.transport || null,
    ewayBill: ewayBill ? {
      status: ewayBill.status || '',
      required: Boolean(ewayBill.required),
      ewbNo: ewayBill.ewbNo || '',
      generatedAt: ewayBill.generatedAt || null,
      validTill: ewayBill.validTill || null,
      distance: ewayBill.distance ?? null,
      generatedBy,
      hasQr: Boolean(ewayBill.qrCodeUrl),
      hasPdf: Boolean(ewayBill.pdfUrl),
      reusedFromRdcNo: ewayBill.reusedFromRdcNo || '',
      cancelledAt: ewayBill.cancelledAt || null,
      cancelReason: ewayBill.cancelReason || '',
      cancelReasonCode: ewayBill.cancelReasonCode ?? null,
      errorCode: ewayBill.errorCode || '',
      errorMessage: ewayBill.errorMessage || '',
    } : null,
  };
}

export function salesReturnEwbReadiness(sr, ctx) {
  let config;
  try {
    config = gstzenConfig();
  } catch (err) {
    return { enabled: false, environment: '', tokenConfigured: false, registrationEnabled: false, blockedReason: err.message };
  }
  const base = { enabled: config.enabled, environment: config.environment, tokenConfigured: Boolean(config.token) };
  const docErr = salesReturnEinvoiceEligibilityError(sr);
  if (docErr) return { ...base, registrationEnabled: false, blockedReason: docErr };
  if (!config.enabled) {
    const flag = config.environment === 'production' ? 'GSTZEN_ENABLED and GSTZEN_PRODUCTION_ENABLED' : 'GSTZEN_ENABLED';
    return { ...base, registrationEnabled: false, blockedReason: `GSTZen is disabled on the server (${flag}).` };
  }
  if (!config.token) {
    const tokenKey = config.environment === 'production' ? 'GSTZEN_PRODUCTION_API_TOKEN' : 'GSTZEN_API_TOKEN';
    return { ...base, registrationEnabled: false, blockedReason: `Missing GSTZen API token (${tokenKey}) in server environment.` };
  }
  if (ctx) {
    const sandboxProblem = sandboxGstinProblem(config, ctx.warehouseGstin, ctx.returningBranch.gstin);
    if (sandboxProblem) return { ...base, registrationEnabled: Boolean(ctx.registration?.enabled), blockedReason: sandboxProblem };
    if (!ctx.registration?.enabled) {
      return {
        ...base,
        registrationEnabled: false,
        blockedReason: `Enable GSTZen for Warehouse GSTIN ${ctx.warehouseGstin} in Settings → GSTZen.`,
      };
    }
  }
  return { ...base, registrationEnabled: true, blockedReason: '' };
}

export async function processSalesReturnEwayBill(id, {
  action = 'generate',
  transport,
  dispatchFrom,
  shipTo,
  actor = '',
  actorName = '',
  reason = '',
  cancelReasonCode = 2,
  ewbNo = '',
} = {}) {
  if (!isValidObjectId(id)) throw new GstzenError('Sales Return ID is invalid.');
  if (!['generate', 'refreshEwb', 'cancelEwb', 'linkRdcEwb'].includes(action)) {
    throw new GstzenError('Unsupported E-Way Bill action.');
  }
  const config = gstzenConfig();
  if (!config.enabled) throw new GstzenError('GSTZen is disabled on the server.');

  const lock = randomUUID();
  const now = new Date();
  const sr = await StoreSalesReturn.findOneAndUpdate(
    { _id: id, 'gstzen.lock': { $exists: false } },
    { $set: { 'gstzen.lock': lock, 'gstzen.leaseUntil': new Date(+now + config.timeout * 4 + 60000) } },
    { new: true },
  ).lean();
  if (!sr) {
    throw new GstzenError('A statutory request is already in progress for this Sales Return. Please wait and refresh.', 'RETRY', 409);
  }

  const filter = { _id: id, 'gstzen.lock': lock };
  const patch = {};
  let operation = action === 'generate' ? 'salesReturnEwb' : action;
  const safeReason = text(reason).slice(0, 100);
  let failure;

  try {
    const docErr = salesReturnEinvoiceEligibilityError(sr);
    if (docErr) throw new GstzenError(docErr);
    if (sr.gstzen?.environment && sr.gstzen.environment !== config.environment) {
      throw new GstzenError('This Sales Return belongs to a different GSTZen environment.');
    }

    const ctx = await loadSalesReturnEwbContext(sr);
    const readiness = salesReturnEwbReadiness(sr, ctx);
    if (!readiness.registrationEnabled || (action === 'generate' && readiness.blockedReason)) {
      throw new GstzenError(readiness.blockedReason || 'GSTZen is not ready for E-Way Bill generation.');
    }
    if (sr.gstzen?.sellerGstin && sr.gstzen.sellerGstin !== ctx.warehouseGstin) {
      throw new GstzenError('The Warehouse GSTIN changed after the first GSTZen request.');
    }

    if (action === 'linkRdcEwb') {
      if (sr.ewayBill?.status === 'GENERATED' && sr.ewayBill?.ewbNo) {
        throw new GstzenError('An E-Way Bill is already linked or generated for this Sales Return.', 'RECONCILIATION_REQUIRED');
      }
      const match = ctx.rdcInfo.existingRdcEwayBills.find((x) => !ewbNo || x.ewbNo === text(ewbNo));
      if (!match) {
        throw new GstzenError('No active E-Way Bill was found on the linked RDC(s).');
      }
      patch.ewayBill = {
        status: 'GENERATED',
        required: true,
        ewbNo: match.ewbNo,
        generatedAt: match.generatedAt || new Date(),
        validTill: match.validTill || null,
        generatedBy: actorName || String(actor || ''),
        reusedFromRdcNo: match.dcNo,
        errorCode: '',
        errorMessage: '',
      };
      patch['gstzen.environment'] = config.environment;
      patch['gstzen.sellerGstin'] = ctx.warehouseGstin;
      patch['gstzen.lastRequestAt'] = new Date();
      return patch;
    }

    if (action === 'refreshEwb') {
      const targetNo = text(sr.ewayBill?.ewbNo || ewbNo);
      if (!/^\d{12}$/.test(targetNo)) {
        throw new GstzenError('A valid 12-digit E-Way Bill number is required for reconciliation.');
      }
      await StoreSalesReturn.updateOne(filter, {
        $set: { 'gstzen.operation': 'getEwb', 'gstzen.lastRequestAt': new Date() },
      });
      const response = await gstzenRequest('getEwb', {
        sellerGstin: ctx.warehouseGstin,
        data: { ewbNo: Number(targetNo) },
      });
      if (!response?.ewbNo) throw providerRejection(response || {});
      const expectedDate = indiaDate(sr.returnDate);
      if (
        String(response.ewbNo) !== targetNo
        || (response.toGstin && response.toGstin !== ctx.warehouseGstin)
        || (response.docNo && text(response.docNo).toUpperCase() !== text(sr.returnNo).toUpperCase())
        || (response.docDate && response.docDate !== expectedDate)
      ) {
        throw new GstzenError('GSTZen returned details for a different E-Way Bill or document.');
      }
      if (response.status === 'CNL') {
        patch.ewayBill = {
          ...(sr.ewayBill || {}),
          status: 'CANCELLED',
          ewbNo: targetNo,
          cancelledAt: sr.ewayBill?.cancelledAt || new Date(),
          errorCode: '',
          errorMessage: '',
        };
      } else {
        patch.ewayBill = {
          ...(sr.ewayBill || {}),
          status: 'GENERATED',
          required: true,
          ...readEwbResponse(response),
          generatedBy: sr.ewayBill?.generatedBy || actorName || String(actor || ''),
          errorCode: '',
          errorMessage: '',
        };
      }
      return patch;
    }

    if (action === 'cancelEwb') {
      const current = sr.ewayBill;
      if (current?.status !== 'GENERATED' || !current.ewbNo) {
        throw new GstzenError('No active E-Way Bill is available to cancel.');
      }
      if (current.reusedFromRdcNo) {
        throw new GstzenError(`This E-Way Bill belongs to RDC ${current.reusedFromRdcNo}. Cancel it from the source RDC document.`);
      }
      if (!current.generatedAt || Date.now() - +new Date(current.generatedAt) >= 86400000) {
        throw new GstzenError('An E-Way Bill can only be cancelled within 24 hours of generation.');
      }
      const code = Number(cancelReasonCode);
      if (!Object.hasOwn(EWB_CANCEL_REASONS, code)) {
        throw new GstzenError('Select a valid NIC cancellation reason code (1-4).');
      }
      if (safeReason.length < 3) {
        throw new GstzenError('Enter a cancellation reason (at least 3 characters).');
      }
      await StoreSalesReturn.updateOne(filter, {
        $set: { 'gstzen.operation': 'cancelStandaloneEwb', 'gstzen.lastRequestAt': new Date() },
      });
      const result = await gstzenRequest('cancelStandaloneEwb', {
        sellerGstin: ctx.warehouseGstin,
        data: {
          ewbNo: Number(current.ewbNo),
          cancelRsnCode: code,
          cancelRmrk: safeReason,
        },
      });
      const ok = Number(result?.status) === 1 || (result?.status !== 0 && /ewb cancelled|cancelled successfully/i.test(String(result?.message || '')));
      if (!ok) throw providerRejection(result || {});
      patch.ewayBill = {
        ...current,
        status: 'CANCELLED',
        cancelledAt: new Date(),
        cancelReason: safeReason,
        cancelReasonCode: code,
        errorCode: '',
        errorMessage: '',
      };
      return patch;
    }

    // action === 'generate'
    if (sr.ewayBill?.ewbNo && ISSUED_STATUSES.includes(sr.ewayBill?.status)) {
      throw new GstzenError('An E-Way Bill already exists (or requires reconciliation) for this Sales Return.', 'RECONCILIATION_REQUIRED');
    }
    if (sr.ewayBill?.status === 'RECONCILIATION_REQUIRED') {
      throw new GstzenError('A previous request may have already generated an E-Way Bill. Reconcile before retrying.', 'RECONCILIATION_REQUIRED');
    }
    if (ctx.rdcInfo.existingRdcEwayBills.length > 0) {
      const list = ctx.rdcInfo.existingRdcEwayBills.map((x) => `${x.dcNo} (${x.ewbNo})`).join(', ');
      throw new GstzenError(`Linked RDC already has an active E-Way Bill: ${list}. Reuse that reference instead of generating a duplicate.`);
    }

    const applicability = salesReturnEwbApplicability(sr, ctx.parties, ctx.rdcInfo);
    if (!applicability.physicalMovement) {
      throw new GstzenError(applicability.reason);
    }

    const ewbTransport = transportDetails(transport || sr.gstzen?.transport || {});
    const payload = buildSalesReturnEwbPayload(sr, ctx, ewbTransport, { dispatchFrom, shipTo });

    await StoreSalesReturn.updateOne(filter, {
      $set: {
        'gstzen.operation': 'salesReturnEwb',
        'gstzen.lastRequestAt': new Date(),
        'ewayBill.status': 'PROCESSING',
        'ewayBill.required': applicability.required,
      },
    });

    const result = await gstzenRequest('standaloneEwb', {
      data: payload,
      sellerGstin: ctx.warehouseGstin,
    });
    if (!result || result.status === 'ERR' || result.status === 0 || result.errorDetails) {
      throw providerRejection(result || {});
    }

    patch.ewayBill = {
      status: 'GENERATED',
      required: applicability.required,
      generatedAt: new Date(),
      generatedBy: actorName || String(actor || ''),
      ...readEwbResponse(result),
      errorCode: '',
      errorMessage: '',
    };
    patch['gstzen.provider'] = 'GSTZEN';
    patch['gstzen.environment'] = config.environment;
    patch['gstzen.sellerGstin'] = ctx.warehouseGstin;
    patch['gstzen.lastRequestAt'] = new Date();
    if (transport) {
      patch['gstzen.transport'] = {
        ...transport,
        ...(dispatchFrom ? { dispatchFrom } : {}),
        ...(shipTo ? { shipTo } : {}),
      };
    }
    return patch;
  } catch (error) {
    failure = error;
    const current = patch.ewayBill || sr.ewayBill || {};
    const status = ISSUED_STATUSES.includes(current.status) && error.kind !== 'RECONCILIATION_REQUIRED'
      ? current.status
      : (error.kind === 'RECONCILIATION_REQUIRED' ? 'RECONCILIATION_REQUIRED' : 'FAILED');
    patch.ewayBill = {
      ...current,
      status,
      errorCode: String(error.code || ''),
      errorMessage: String(error.message || 'GSTZen E-Way Bill request failed.').slice(0, 350),
      retryCount: (current.retryCount || 0) + (action === 'generate' ? 1 : 0),
      ...(error.ewbNo ? { ewbNo: String(error.ewbNo) } : {}),
    };
    if (transport && action === 'generate') {
      patch['gstzen.transport'] = {
        ...transport,
        ...(dispatchFrom ? { dispatchFrom } : {}),
        ...(shipTo ? { shipTo } : {}),
      };
    }
  } finally {
    const update = {
      $unset: { 'gstzen.lock': 1, 'gstzen.leaseUntil': 1, 'gstzen.operation': 1 },
    };
    if (Object.keys(patch).length) update.$set = patch;
    update.$push = {
      'gstzen.audit': {
        at: new Date(),
        operation,
        actor: String(actor || ''),
        reason: safeReason,
        status: patch.ewayBill?.status || '',
      },
    };
    await StoreSalesReturn.updateOne(filter, update);
  }

  if (failure) throw failure;
  return patch;
}

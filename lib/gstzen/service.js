import { createHash, randomUUID } from 'node:crypto';
import { isValidObjectId } from 'mongoose';
import SalesInvoice from '@/models/SalesInvoice';
import StoreSalesInvoice from '@/models/StoreSalesInvoice';
import GstzenDocument from '@/models/GstzenDocument';
import { gstzenConfig, sandboxGstinProblem } from './config.js';
import { GstzenError, gstzenRequest, providerRejection } from './client.js';
import { loadInvoiceParties, standalonePayload, transportDetails } from './invoiceMapper.js';
import { invoiceEligibility } from './eligibility.js';
import { buildINV01 } from './buildINV01.js';
import { readInvoiceResponse, readEwbResponse, recoveredInvoiceResponse, signedInvoiceData } from './responses.js';

export const invoiceModels = { sales: SalesInvoice, interstore: StoreSalesInvoice };
const issued = ['GENERATED', 'CANCELLED', 'RECONCILIATION_REQUIRED'];
export const statutoryMutationFilter = {
  'gstzen.lock': { $exists: false },
  'einvoice.status': { $nin: issued }, 'ewayBill.status': { $nin: issued },
};

export function isGstzenEnabled() {
  try {
    return gstzenConfig().enabled;
  } catch {
    return false;
  }
}

export function gstzenQueueFields({ ready = true, auto = true, ewbRequired = true } = {}) {
  if (!isGstzenEnabled()) return {};
  return {
    gstzen: { provider: 'GSTZEN', ready, ...(ready && auto ? { nextAttemptAt: new Date() } : {}) },
    ...(!auto ? {
      einvoice: { status: 'PENDING', required: true },
      ewayBill: ewbRequired ? { status: 'PENDING', required: true } : { status: 'NOT_APPLICABLE', required: false },
    } : {}),
  };
}

export async function gstzenReadiness(invoice) {
  let config;
  try {
    config = gstzenConfig();
  } catch (err) {
    return { enabled: false, environment: '', tokenConfigured: false, registrationEnabled: false, blockedReason: err.message };
  }
  const base = { enabled: config.enabled, environment: config.environment, tokenConfigured: Boolean(config.token) };
  if (!config.enabled) {
    const flag = config.environment === 'production' ? 'GSTZEN_ENABLED and GSTZEN_PRODUCTION_ENABLED' : 'GSTZEN_ENABLED';
    return { ...base, registrationEnabled: false, blockedReason: `GSTZen e-invoicing is disabled on the server (${flag}).` };
  }
  if (!config.token) {
    const tokenKey = config.environment === 'production' ? 'GSTZEN_PRODUCTION_API_TOKEN' : 'GSTZEN_API_TOKEN';
    return { ...base, registrationEnabled: false, blockedReason: `Missing GSTZen API token (${tokenKey}) in server environment.` };
  }
  try {
    const parties = await loadInvoiceParties(invoice);
    const sellerGstin = parties.seller.gstin;
    const reg = parties.registration;
    const sandboxProblem = sandboxGstinProblem(config, sellerGstin, parties.buyer.gstin);
    if (sandboxProblem) return { ...base, sellerGstin, registrationEnabled: Boolean(reg?.enabled), blockedReason: sandboxProblem };
    if (!reg?.enabled) {
      return { ...base, sellerGstin, registrationEnabled: false,
        blockedReason: `Enable GSTZen for seller GSTIN ${sellerGstin || '(missing GSTIN)'} in Settings → GSTZen.` };
    }
    const { invoiceError } = invoiceEligibility(invoice, { ...parties, registration: reg });
    return { ...base, sellerGstin, registrationEnabled: true, blockedReason: invoiceError || '' };
  } catch (err) {
    return { ...base, registrationEnabled: false, blockedReason: err.message || 'Unable to verify GSTZen registration.' };
  }
}

export async function makeInvoiceReady(model, invoice, { auto = true } = {}) {
  if (invoice.gstzen?.provider === 'GSTZEN') {
    await model.updateOne({ _id: invoice._id, 'gstzen.ready': false }, {
      $set: { 'gstzen.ready': true, ...(auto ? { 'gstzen.nextAttemptAt': new Date() } : {}) },
    });
  }
}

function isBelowEwbThreshold(invoice) {
  const rawNet = invoice?.netValue;
  if (rawNet == null || !Number.isFinite(Number(rawNet))) return false;
  const consignmentValue = Number(rawNet) - Number(invoice.roundOff || 0) - Number(invoice.payableRounding || 0);
  if (consignmentValue > 50000) return false;
  if (invoice?.gstzen?.ewayBillRequired === true) return false;
  const ewayBill = invoice?.ewayBill;
  const locked = Boolean(ewayBill?.ewbNo)
    || ['GENERATED', 'CANCELLED', 'RECONCILIATION_REQUIRED', 'PROCESSING'].includes(ewayBill?.status);
  return !locked;
}

export function statutorySummary(invoice) {
  const { gstzen, einvoice, ewayBill } = invoice;
  const belowThreshold = isBelowEwbThreshold(invoice);
  const effectiveEwb = belowThreshold
    ? { status: 'NOT_APPLICABLE', required: false, ewbNo: ewayBill?.ewbNo,
        generatedAt: ewayBill?.generatedAt, validTill: ewayBill?.validTill, errorMessage: '' }
    : ewayBill && { status: ewayBill.status, required: ewayBill.required, ewbNo: ewayBill.ewbNo,
        generatedAt: ewayBill.generatedAt, validTill: ewayBill.validTill, errorMessage: ewayBill.errorMessage };
  return {
    environment: gstzen?.environment, lastAttemptAt: gstzen?.lastRequestAt,
    queued: Boolean(gstzen?.ready && gstzen?.nextAttemptAt),
    transport: gstzen?.transport,
    ewayBillNeedsReview: !belowThreshold && ewayBill?.status === 'PENDING' && ewayBill.errorCode === 'APPLICABILITY_REVIEW',
    einvoice: einvoice && { status: einvoice.status, required: einvoice.required, irn: einvoice.irn,
      ackNo: einvoice.ackNo, ackDate: einvoice.ackDate, errorMessage: einvoice.errorMessage },
    ewayBill: effectiveEwb,
  };
}

async function claimDocument(invoice, kind, payload, year, environment) {
  const key = createHash('sha256').update([
    environment, payload.SellerDtls.Gstin, year, payload.DocDtls.Typ, payload.DocDtls.No.toUpperCase(),
  ].join(':')).digest('hex');
  let claim;
  try {
    claim = await GstzenDocument.findOneAndUpdate({ _id: key }, {
      $setOnInsert: { kind, invoiceId: invoice._id },
    }, { upsert: true, new: true, timestamps: false }).lean();
  } catch (error) {
    if (error.code !== 11000) throw error;
    claim = await GstzenDocument.findById(key).lean();
  }
  if (claim?.kind !== kind || String(claim.invoiceId) !== String(invoice._id)) {
    throw new GstzenError('A different ERP invoice already claims this seller GSTIN, financial year and document number.', 'RECONCILIATION_REQUIRED');
  }
}

function statutoryStatus(status, required, details = {}) {
  return { status, required, ...details };
}

export async function processGstzenInvoice(kind, id, { action = 'auto', transport, actor = '', reason = '', recovery, ewayBillDecision } = {}) {
  const Model = invoiceModels[kind];
  if (!Model || !isValidObjectId(id)) throw new GstzenError('Invoice is invalid.');
  const config = gstzenConfig();
  if (!config.enabled) throw new GstzenError('GSTZen is disabled.');
  const lock = randomUUID();
  const now = new Date();
  const invoice = await Model.findOneAndUpdate({
    _id: id, 'gstzen.ready': { $ne: false }, 'gstzen.lock': { $exists: false },
    ...(action === 'auto' ? { 'gstzen.nextAttemptAt': { $lte: now } } : {}),
  }, { $set: { 'gstzen.lock': lock, 'gstzen.leaseUntil': new Date(+now + config.timeout * 4 + 60000) } }, { new: true }).lean();
  if (!invoice) return null;
  const filter = { _id: id, 'gstzen.lock': lock };
  const patch = {};
  let nextAttemptAt;
  let target = ['ewayBill', 'cancelEwb', 'reviewEwb', 'refreshEwb'].includes(action) ? 'ewayBill' : 'einvoice';
  let operation = '';
  const safeReason = String(reason).trim().slice(0, 100);
  let failure;
  const markRequest = async (name, field) => {
    operation = name;
    target = field;
    const set = { 'gstzen.operation': name, 'gstzen.lastRequestAt': new Date() };
    if (name !== 'getEwb' && !name.startsWith('cancel')) {
      set[field + '.status'] = 'PROCESSING';
      set[field + '.required'] = true;
      if (name === 'combined') {
        set['ewayBill.status'] = 'PROCESSING';
        set['ewayBill.required'] = true;
      }
    }
    const result = await Model.updateOne(filter, { $set: set });
    if (!result.matchedCount) throw new GstzenError('The GSTZen processing lock expired.', 'RECONCILIATION_REQUIRED');
  };
  try {
    if (invoice.gstzen?.environment && invoice.gstzen.environment !== config.environment) throw new Error('Invoice belongs to a different GSTZen environment.');
    const parties = await loadInvoiceParties(invoice);
    const sellerGstin = parties.seller.gstin;
    const registration = parties.registration || {};
    if (invoice.gstzen?.sellerGstin && invoice.gstzen.sellerGstin !== sellerGstin) throw new Error('The seller GSTIN changed after the first request.');
    const sandboxProblem = sandboxGstinProblem(config, sellerGstin, parties.buyer.gstin);
    if (sandboxProblem) throw new GstzenError(sandboxProblem);
    const eligibility = invoiceEligibility(invoice, { ...parties, registration });
    const { required, invoiceError, year } = eligibility;
    const ewbReview = eligibility.ewbReview && invoice.gstzen?.ewayBillRequired === undefined;
    const ewbRequired = eligibility.ewbReview ? invoice.gstzen?.ewayBillRequired === true : eligibility.ewbRequired;
    if (!invoice.einvoice?.status) patch.einvoice = statutoryStatus(invoiceError ? 'FAILED' : required ? 'PENDING' : 'NOT_APPLICABLE', required || Boolean(invoiceError),
      invoiceError ? { errorMessage: invoiceError } : {});
    if (!invoice.ewayBill?.status) {
      patch.ewayBill = statutoryStatus(ewbRequired || ewbReview ? 'PENDING' : 'NOT_APPLICABLE', ewbRequired || ewbReview,
        ewbReview ? { errorCode: 'APPLICABILITY_REVIEW', errorMessage: 'Review the applicable state rule, exemptions and taxable consignment value before dispatch.' } : {});
    } else if (!ewbRequired && !ewbReview && !invoice.ewayBill.ewbNo
      && ['PENDING', 'FAILED'].includes(invoice.ewayBill.status)) {
      patch.ewayBill = statutoryStatus('NOT_APPLICABLE', false, { errorCode: '', errorMessage: '' });
    }
    if (!registration.enabled) {
      if (action !== 'auto') throw new Error('Enable GSTZen for the selling GST registration first.');
      return;
    }
    patch['gstzen.environment'] = config.environment;
    patch['gstzen.sellerGstin'] = sellerGstin;

    if (action === 'reviewEwb') {
      if (!ewbReview || typeof ewayBillDecision !== 'boolean' || safeReason.length < 3) {
        throw new Error('Provide an applicability decision and its basis for this review.');
      }
      patch['gstzen.ewayBillRequired'] = ewayBillDecision;
      patch.ewayBill = statutoryStatus(ewayBillDecision ? 'PENDING' : 'NOT_APPLICABLE', ewayBillDecision);
      operation = 'reviewEwb';
      if (invoice.gstzen?.nextAttemptAt) nextAttemptAt = invoice.gstzen.nextAttemptAt;
      return;
    }

    if (action === 'reconcileInvoice') {
      if (invoice.einvoice?.status !== 'RECONCILIATION_REQUIRED') throw new Error('This invoice is not awaiting reconciliation.');
      const payload = buildINV01(invoice, parties);
      const response = recoveredInvoiceResponse(recovery || {});
      const recovered = readInvoiceResponse(response, payload, config.environment);
      await claimDocument(invoice, kind, payload, year, config.environment);
      operation = 'reconcileInvoice';
      patch.einvoice = statutoryStatus('GENERATED', true, recovered);
      return;
    }

    if (action === 'refreshEwb') {
      target = 'ewayBill';
      const number = invoice.ewayBill?.ewbNo || (invoice.ewayBill?.status === 'RECONCILIATION_REQUIRED' ? recovery?.ewbNo : '');
      if (!/^\d{12}$/.test(number || '')) throw new Error('A GSTZen E-Way Bill number is required for lookup.');
      await markRequest('getEwb', target);
      const response = await gstzenRequest('getEwb', { sellerGstin, data: { ewbNo: Number(number) } });
      if (!response.ewbNo) throw providerRejection(response);
      const payload = buildINV01(invoice, { ...parties, standalone: !invoice.einvoice?.irn });
      if (String(response.ewbNo) !== String(number) || response.fromGstin !== sellerGstin
        || String(response.docNo).toUpperCase() !== payload.DocDtls.No || response.docType !== 'INV'
        || response.docDate !== payload.DocDtls.Dt) throw new Error('GSTZen returned details for a different E-Way Bill or invoice.');
      if (response.status === 'CNL') patch.ewayBill = { ...invoice.ewayBill, status: 'CANCELLED', cancelledAt: new Date() };
      else patch.ewayBill = statutoryStatus('GENERATED', invoice.ewayBill.required, readEwbResponse(response));
      return;
    }

    const cancelling = action === 'cancelInvoice' || action === 'cancelEwb';
    if (cancelling) {
      const current = invoice[target];
      if (current?.status !== 'GENERATED' || !current.generatedAt || Date.now() - +current.generatedAt >= 86400000) {
        throw new Error('An active statutory document within 24 hours of generation is required.');
      }
      if (safeReason.length < 3) throw new Error('Enter a cancellation reason.');
      if (target === 'einvoice' && ['GENERATED', 'PROCESSING', 'RECONCILIATION_REQUIRED'].includes(invoice.ewayBill?.status)) {
        throw new Error('Confirm cancellation of the linked E-Way Bill before cancelling the IRN.');
      }
      if (target === 'ewayBill' && !invoice.einvoice?.irn) throw new Error('Use GSTZen to cancel a standalone E-Way Bill.');
      const payload = buildINV01(invoice, parties);
      await markRequest(target === 'einvoice' ? 'cancelInvoice' : 'cancelLinkedEwb', target);
      const result = await gstzenRequest(operation, { data: payload, sellerGstin });
      if ((target === 'einvoice' ? result.IrnStatus : result.EwbStatus) !== 'CAN') throw providerRejection(result);
      patch[target] = { ...current, status: 'CANCELLED', cancelledAt: new Date(), errorCode: '', errorMessage: '' };
      return;
    }

    if (transport) patch['gstzen.transport'] = transport;
    const transportInput = transport || invoice.gstzen?.transport;
    const currentIrn = invoice.einvoice?.irn;
    const auto = action === 'auto';
    const wantsInvoice = action === 'invoice' || (auto && required && config.autoEinvoice && registration.autoEinvoice !== false
      && (!invoice.einvoice?.status || invoice.einvoice.status === 'PENDING'));
    const wantsEwb = action === 'ewayBill' || (auto && ewbRequired && config.autoEwayBill && registration.autoEwayBill !== false
      && (!invoice.ewayBill?.status || invoice.ewayBill.status === 'PENDING'));
    if (action === 'ewayBill' && !ewbRequired) {
      if (ewbReview) throw new Error('E-Way Bill applicability needs review.');
      patch.ewayBill = statutoryStatus('NOT_APPLICABLE', false, { errorCode: '', errorMessage: '' });
      operation = 'skipEwbNotApplicable';
      return;
    }
    if (wantsInvoice && invoiceError) throw new Error(invoiceError);
    let ewbTransport;
    if ((wantsEwb || (wantsInvoice && ewbRequired && config.autoEwayBill && registration.autoEwayBill !== false))
      && !issued.includes(invoice.ewayBill?.status)) {
      try {
        ewbTransport = transportDetails(transportInput);
      } catch (error) {
        patch.ewayBill = statutoryStatus('PENDING', true, { errorMessage: error.message });
        if (action === 'ewayBill') throw error;
      }
    }
    if (wantsInvoice && !currentIrn && !issued.includes(invoice.einvoice?.status)) {
      if (!required) throw new Error('This invoice is outside the configured e-invoice mandate.');
      const payload = buildINV01(invoice, { ...parties, transport: ewbTransport, consolidate: kind === 'interstore' });
      await claimDocument(invoice, kind, payload, year, config.environment);
      await markRequest(ewbTransport ? 'combined' : 'invoice', 'einvoice');
      const result = await gstzenRequest('invoice', { data: payload, sellerGstin });
      patch.einvoice = statutoryStatus('GENERATED', true, readInvoiceResponse(result, payload, config.environment));
      patch['gstzen.uuid'] = result.uuid;
      if (ewbTransport) {
        try {
          patch.ewayBill = statutoryStatus('GENERATED', true, readEwbResponse(result));
        } catch (error) {
          patch.ewayBill = statutoryStatus(result.EwbStatus === 'ERR' ? 'FAILED' : 'RECONCILIATION_REQUIRED', true,
            { ewbNo: result.EwbNo ? String(result.EwbNo) : undefined, errorMessage: error.message });
        }
      }
      return;
    }
    if (wantsEwb && ewbTransport && !issued.includes(invoice.ewayBill?.status)) {
      target = 'ewayBill';
      if (invoiceError) throw new Error(invoiceError);
      if ((required && !currentIrn) || invoice.einvoice?.status === 'CANCELLED') throw new Error('An active IRN is required before generating its E-Way Bill.');
      const payload = buildINV01(invoice, {
        ...parties, transport: ewbTransport, standalone: !currentIrn, consolidate: kind === 'interstore' && !currentIrn,
      });
      const signed = currentIrn && kind === 'interstore' && signedInvoiceData(invoice);
      if (signed) {
        if (['AssVal', 'CgstVal', 'SgstVal', 'IgstVal', 'RndOffAmt', 'TotInvVal']
          .some(field => Number(signed.ValDtls[field] ?? 0) !== payload.ValDtls[field])) {
          throw new GstzenError('The signed e-invoice totals differ from the saved invoice.', 'RECONCILIATION_REQUIRED');
        }
        payload.ItemList = signed.ItemList;
        payload.ValDtls = signed.ValDtls;
      }
      await claimDocument(invoice, kind, payload, year, config.environment);
      await markRequest(currentIrn ? 'ewbByInvoice' : 'standaloneEwb', 'ewayBill');
      const result = await gstzenRequest(operation, { data: currentIrn ? payload : standalonePayload(payload), sellerGstin });
      if (currentIrn && result.Irn && result.Irn !== currentIrn) throw new GstzenError('GSTZen returned a different IRN for the linked E-Way Bill.', 'RECONCILIATION_REQUIRED');
      patch.ewayBill = statutoryStatus('GENERATED', true, readEwbResponse(result));
    }
  } catch (error) {
    failure = error;
    const current = patch[target] || invoice[target] || {};
    const count = current.retryCount || 0;
    let status = error.kind || 'FAILED';
    if (status === 'RETRY' && count < config.maxRetries && !operation.startsWith('cancel')) {
      status = 'PENDING';
      nextAttemptAt = new Date(Date.now() + 60000 * 2 ** count);
    } else if (status === 'RETRY') status = 'FAILED';
    if (issued.includes(current.status) && status !== 'RECONCILIATION_REQUIRED') status = current.status;
    if (!operation && (action === 'reviewEwb' || current.errorCode === 'APPLICABILITY_REVIEW')) {
      if (invoice.gstzen?.nextAttemptAt) nextAttemptAt = invoice.gstzen.nextAttemptAt;
    } else {
      patch[target] = { ...current, ...(error.ewbNo ? { ewbNo: error.ewbNo } : {}), status,
        errorCode: error.code, errorMessage: error.message, retryCount: count + (nextAttemptAt ? 1 : 0) };
    }
    if (operation === 'combined' && status === 'RECONCILIATION_REQUIRED') {
      patch.ewayBill = statutoryStatus(status, true, { errorMessage: error.message });
    }
  } finally {
    const unset = { 'gstzen.lock': 1, 'gstzen.leaseUntil': 1, 'gstzen.operation': 1 };
    if (nextAttemptAt) patch['gstzen.nextAttemptAt'] = nextAttemptAt;
    else unset['gstzen.nextAttemptAt'] = 1;
    const update = { $unset: unset };
    if (Object.keys(patch).length) update.$set = patch;
    if (operation) update.$push = { 'gstzen.audit': { at: new Date(), operation, actor, reason: safeReason, status: patch[target]?.status } };
    await Model.updateOne(filter, update);
  }
  if (failure && action !== 'auto') throw failure;
}

export async function runGstzenQueue(limit = 5) {
  if (!gstzenConfig().enabled) return 0;
  let count = 0;
  for (const [kind, Model] of Object.entries(invoiceModels)) {
    const now = new Date();
    const expired = await Model.find({ 'gstzen.leaseUntil': { $lte: now } }).limit(limit).lean();
    for (const invoice of expired) {
      const operation = invoice.gstzen.operation;
      const field = ['ewbByInvoice', 'standaloneEwb', 'cancelLinkedEwb'].includes(operation) ? 'ewayBill' : 'einvoice';
      const update = { $unset: { 'gstzen.lock': 1, 'gstzen.leaseUntil': 1, 'gstzen.operation': 1 } };
      if (operation && operation !== 'getEwb') {
        update.$unset['gstzen.nextAttemptAt'] = 1;
        update.$set = { [field + '.status']: 'RECONCILIATION_REQUIRED', [field + '.errorMessage']: 'The previous worker stopped after starting a GSTZen request.' };
        if (operation === 'combined') update.$set['ewayBill.status'] = 'RECONCILIATION_REQUIRED';
      }
      await Model.updateOne({ _id: invoice._id, 'gstzen.lock': invoice.gstzen.lock }, update);
    }
    const pending = await Model.find({ 'gstzen.nextAttemptAt': { $lte: new Date() }, 'gstzen.lock': { $exists: false } })
      .select('_id').sort({ 'gstzen.nextAttemptAt': 1 }).limit(limit).lean();
    for (const invoice of pending) {
      await processGstzenInvoice(kind, invoice._id);
      count++;
    }
  }
  return count;
}

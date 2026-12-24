import { createHash, randomUUID } from 'node:crypto';
import { isValidObjectId } from 'mongoose';
import StoreSalesReturn from '@/models/StoreSalesReturn';
import StoreSalesInvoice from '@/models/StoreSalesInvoice';
import GstzenDocument from '@/models/GstzenDocument';
import User from '@/models/User';
import { normalizeGstin } from '@/lib/gstin';
import { gstzenConfig, sandboxGstinProblem } from './config.js';
import { GstzenError, gstzenRequest, providerRejection } from './client.js';
import { buildINV01, indiaDate, validGstin } from './buildINV01.js';
import { loadSalesReturnParties } from './invoiceMapper.js';
import { invoiceEligibility } from './eligibility.js';
import { readInvoiceResponse, recoveredInvoiceResponse } from './responses.js';

const ISSUED_STATUSES = ['GENERATED', 'CANCELLED', 'RECONCILIATION_REQUIRED'];
const text = (v) => String(v ?? '').trim();

export function salesReturnEinvoiceEligibilityError(sr) {
  if (!sr) return 'Sales Return does not exist.';
  if (sr.sourceType === 'purchaseReturn') {
    return 'E-Invoice Credit Note can only be generated for Warehouse Sales Returns, not auto-generated branch Purchase Returns.';
  }
  if (sr.status !== 'confirmed') {
    return `Sales Return status must be confirmed before generating an E-Invoice (current: ${sr.status || 'unknown'}).`;
  }
  if (!sr.returnNo) return 'Sales Return number is missing.';
  if (!sr.returnDate) return 'Sales Return date is missing.';
  if (!Array.isArray(sr.items) || !sr.items.length) return 'Sales Return has no returned items.';
  if (sr.sourceType !== 'warehouseSalesReturn' && !sr.returningLocationId && !sr.physicalStockViaRdc) {
    return 'Only finalized Warehouse Sales Returns are eligible for Credit Note E-Invoice generation.';
  }
  return '';
}

function checkDuplicateBarcodes(items = []) {
  const seen = new Set();
  for (const line of items) {
    const barcode = text(line?.barcodeNo).toUpperCase();
    if (!barcode) continue;
    const invKey = text(line?.salesInvoiceId || '');
    const key = `${invKey}|${barcode}`;
    if (seen.has(key)) {
      throw new Error(`Duplicate barcode ${barcode} found in Sales Return items. Reconcile quantities before generating E-Invoice.`);
    }
    seen.add(key);
  }
}

export async function loadSalesReturnInvoiceReferences(sr) {
  const invIds = [
    ...new Set([
      ...(sr.salesInvoiceId ? [String(sr.salesInvoiceId)] : []),
      ...(Array.isArray(sr.salesInvoiceIds) ? sr.salesInvoiceIds.map(String) : []),
      ...(sr.items || []).map((l) => text(l?.salesInvoiceId)).filter(Boolean),
    ].filter(isValidObjectId)),
  ];
  const invoices = invIds.length
    ? await StoreSalesInvoice.find({ _id: { $in: invIds } })
      .select('_id invoiceNo invoiceDate businessId toBusinessId toLocationId customerGstn gstMode status')
      .lean()
    : [];
  const invById = new Map(invoices.map((inv) => [String(inv._id), inv]));

  // Validate compatibility across multiple referenced original invoices
  const distinctBuyerBiz = new Set();
  const distinctGstModes = new Set();
  const distinctBuyerGstins = new Set();
  for (const inv of invoices) {
    if (inv.toBusinessId) distinctBuyerBiz.add(String(inv.toBusinessId));
    if (inv.gstMode) distinctGstModes.add(inv.gstMode);
    const invBuyerGstin = normalizeGstin(inv.customerGstn);
    if (invBuyerGstin) distinctBuyerGstins.add(invBuyerGstin);
  }
  if (distinctBuyerBiz.size > 1) {
    throw new Error('Linked original Sales Invoices belong to different returning businesses.');
  }
  if (distinctBuyerGstins.size > 1) {
    throw new Error('Linked original Sales Invoices carry different buyer GSTINs.');
  }
  if (distinctGstModes.size > 1) {
    throw new Error('Linked original Sales Invoices have conflicting GST modes.');
  }

  const precMap = new Map();
  const addPrec = (invNo, invDate, othRefNo) => {
    const cleanNo = text(invNo);
    if (!cleanNo || !invDate) return;
    if (precMap.has(cleanNo)) return;
    const ref = text(othRefNo);
    precMap.set(cleanNo, {
      InvNo: cleanNo.slice(0, 16),
      InvDt: indiaDate(invDate),
      ...(ref && ref.length <= 20 ? { OthRefNo: ref } : {}),
    });
  };

  for (const line of sr.items || []) {
    const inv = line?.salesInvoiceId ? invById.get(String(line.salesInvoiceId)) : null;
    const invNo = inv?.invoiceNo || line?.salesInvoiceNo || sr.salesInvoiceNo;
    const invDt = inv?.invoiceDate;
    const othRef = text(line?.rdcNo || (Array.isArray(sr.returnDeliveryChallanNos) && sr.returnDeliveryChallanNos.length === 1 ? sr.returnDeliveryChallanNos[0] : '') || line?.originalDcNo);
    addPrec(invNo, invDt, othRef);
  }
  if (!precMap.size && sr.salesInvoiceId && invById.has(String(sr.salesInvoiceId))) {
    const inv = invById.get(String(sr.salesInvoiceId));
    const singleRdc = Array.isArray(sr.returnDeliveryChallanNos) && sr.returnDeliveryChallanNos.length === 1
      ? sr.returnDeliveryChallanNos[0]
      : '';
    addPrec(inv.invoiceNo, inv.invoiceDate, singleRdc);
  }

  return {
    invoices,
    precDocDtls: [...precMap.values()],
  };
}

export function buildSalesReturnCRN(sr, parties, refDocs) {
  const baseErr = salesReturnEinvoiceEligibilityError(sr);
  if (baseErr) throw new Error(baseErr);
  checkDuplicateBarcodes(sr.items);

  if (!parties?.seller?.gstin || !validGstin(parties.seller.gstin)) {
    throw new Error('Warehouse (Seller) GSTIN is missing or invalid.');
  }
  if (!parties?.buyer?.gstin || !validGstin(parties.buyer.gstin)) {
    throw new Error('Returning Branch (Buyer) GSTIN is missing or invalid.');
  }
  if (parties.seller.gstin === parties.buyer.gstin) {
    throw new Error('E-Invoice is not applicable for same-GSTIN stock transfers.');
  }

  const refDtls = refDocs?.precDocDtls?.length ? { PrecDocDtls: refDocs.precDocDtls } : undefined;
  return buildINV01(sr, {
    ...parties,
    docType: 'CRN',
    docNo: sr.returnNo,
    docDate: sr.returnDate,
    refDtls,
  });
}

async function claimSalesReturnDocument(sr, payload, year, environment) {
  const key = createHash('sha256').update([
    environment,
    payload.SellerDtls.Gstin,
    year,
    payload.DocDtls.Typ,
    payload.DocDtls.No.toUpperCase(),
  ].join(':')).digest('hex');
  let claim;
  try {
    claim = await GstzenDocument.findOneAndUpdate(
      { _id: key },
      { $setOnInsert: { kind: 'interstoreReturn', invoiceId: sr._id } },
      { upsert: true, new: true, timestamps: false },
    ).lean();
  } catch (error) {
    if (error.code !== 11000) throw error;
    claim = await GstzenDocument.findById(key).lean();
  }
  if (claim?.kind !== 'interstoreReturn' || String(claim.invoiceId) !== String(sr._id)) {
    throw new GstzenError(
      'A different ERP document already claims this seller GSTIN, financial year, document type and Credit Note number.',
      'RECONCILIATION_REQUIRED',
    );
  }
}

export async function salesReturnEinvoiceSummary(sr) {
  const { gstzen, einvoice } = sr || {};
  const lastGen = [...(gstzen?.audit || [])].reverse().find((e) => e.operation === 'invoice' || e.operation === 'reconcileInvoice');
  let generatedBy = '';
  if (lastGen?.actor && isValidObjectId(lastGen.actor)) {
    const user = await User.findById(lastGen.actor).select('name email').lean().catch(() => null);
    generatedBy = user?.name || user?.email || '';
  } else if (lastGen?.actor) {
    generatedBy = String(lastGen.actor);
  }
  return {
    environment: gstzen?.environment || '',
    lastAttemptAt: gstzen?.lastRequestAt || null,
    processing: Boolean(gstzen?.lock),
    einvoice: einvoice ? {
      status: einvoice.status || '',
      required: Boolean(einvoice.required),
      irn: einvoice.irn || '',
      ackNo: einvoice.ackNo || '',
      ackDate: einvoice.ackDate || null,
      generatedAt: einvoice.generatedAt || null,
      cancelledAt: einvoice.cancelledAt || null,
      errorCode: einvoice.errorCode || '',
      errorMessage: einvoice.errorMessage || '',
      generatedBy,
    } : null,
  };
}

export async function salesReturnEinvoiceReadiness(sr) {
  let config;
  try {
    config = gstzenConfig();
  } catch (err) {
    return { enabled: false, environment: '', tokenConfigured: false, registrationEnabled: false, eligible: false, blockedReason: err.message };
  }
  const base = {
    enabled: config.enabled,
    environment: config.environment,
    tokenConfigured: Boolean(config.token),
  };
  const docErr = salesReturnEinvoiceEligibilityError(sr);
  if (docErr) {
    return { ...base, registrationEnabled: false, eligible: false, blockedReason: docErr };
  }
  if (!config.enabled) {
    const flag = config.environment === 'production' ? 'GSTZEN_ENABLED and GSTZEN_PRODUCTION_ENABLED' : 'GSTZEN_ENABLED';
    return { ...base, registrationEnabled: false, eligible: false, blockedReason: `GSTZen e-invoicing is disabled on the server (${flag}).` };
  }
  if (!config.token) {
    const tokenKey = config.environment === 'production' ? 'GSTZEN_PRODUCTION_API_TOKEN' : 'GSTZEN_API_TOKEN';
    return { ...base, registrationEnabled: false, eligible: false, blockedReason: `Missing GSTZen API token (${tokenKey}) in server environment.` };
  }
  try {
    const parties = await loadSalesReturnParties(sr);
    const sellerGstin = parties.seller.gstin;
    const buyerGstin = parties.buyer.gstin;
    if (sellerGstin && buyerGstin && sellerGstin === buyerGstin) {
      return {
        ...base, sellerGstin, buyerGstin, registrationEnabled: Boolean(parties.registration?.enabled),
        eligible: false, blockedReason: 'E-Invoice is not applicable for same-GSTIN stock transfers.',
      };
    }
    const sandboxProblem = sandboxGstinProblem(config, sellerGstin, buyerGstin);
    if (sandboxProblem) {
      return { ...base, sellerGstin, buyerGstin, registrationEnabled: Boolean(parties.registration?.enabled), eligible: false, blockedReason: sandboxProblem };
    }
    if (!parties.registration?.enabled) {
      return {
        ...base, sellerGstin, buyerGstin, registrationEnabled: false, eligible: false,
        blockedReason: `Enable GSTZen for seller GSTIN ${sellerGstin || '(missing GSTIN)'} in Settings → GSTZen.`,
      };
    }
    const normalized = {
      invoiceDate: sr.returnDate,
      createdAt: sr.createdAt,
      netValue: sr.netValue,
      roundOff: sr.roundOff,
      payableRounding: 0,
      items: sr.items,
      toLocationId: sr.returningLocationId || sr.fromLocationId,
    };
    const { required, invoiceError } = invoiceEligibility(normalized, parties);
    if (invoiceError) {
      return { ...base, sellerGstin, buyerGstin, registrationEnabled: true, eligible: false, blockedReason: invoiceError };
    }
    if (!required) {
      return { ...base, sellerGstin, buyerGstin, registrationEnabled: true, eligible: false, blockedReason: 'This Credit Note is outside the configured e-invoice mandate.' };
    }
    // Validate invoice references & payload shape without calling GSTZen
    const refDocs = await loadSalesReturnInvoiceReferences(sr);
    buildSalesReturnCRN(sr, parties, refDocs);
    return { ...base, sellerGstin, buyerGstin, registrationEnabled: true, eligible: true, blockedReason: '' };
  } catch (err) {
    return { ...base, registrationEnabled: false, eligible: false, blockedReason: err.message || 'Unable to verify Credit Note E-Invoice readiness.' };
  }
}

export async function processSalesReturnEinvoice(id, { action = 'invoice', actor = '', reason = '', recovery } = {}) {
  if (!isValidObjectId(id)) throw new GstzenError('Sales Return ID is invalid.');
  const config = gstzenConfig();
  if (!config.enabled) throw new GstzenError('GSTZen is disabled on the server.');
  if (!['invoice', 'reconcileInvoice', 'cancelInvoice'].includes(action)) {
    throw new GstzenError('Unsupported E-Invoice action.');
  }

  const lock = randomUUID();
  const now = new Date();
  const sr = await StoreSalesReturn.findOneAndUpdate(
    { _id: id, 'gstzen.lock': { $exists: false } },
    { $set: { 'gstzen.lock': lock, 'gstzen.leaseUntil': new Date(+now + config.timeout * 4 + 60000) } },
    { new: true },
  ).lean();
  if (!sr) {
    throw new GstzenError('An E-Invoice request is already in progress for this Sales Return. Please wait and refresh.', 'RETRY', 409);
  }

  const filter = { _id: id, 'gstzen.lock': lock };
  const patch = {};
  let operation = '';
  const safeReason = text(reason).slice(0, 100);
  let failure;

  const markRequest = async (name) => {
    operation = name;
    const set = { 'gstzen.operation': name, 'gstzen.lastRequestAt': new Date() };
    if (name !== 'cancelInvoice') {
      set['einvoice.status'] = 'PROCESSING';
      set['einvoice.required'] = true;
    }
    const result = await StoreSalesReturn.updateOne(filter, { $set: set });
    if (!result.matchedCount) {
      throw new GstzenError('The GSTZen processing lock expired.', 'RECONCILIATION_REQUIRED');
    }
  };

  try {
    const docErr = salesReturnEinvoiceEligibilityError(sr);
    if (docErr) throw new GstzenError(docErr);
    if (sr.gstzen?.environment && sr.gstzen.environment !== config.environment) {
      throw new GstzenError('This Sales Return belongs to a different GSTZen environment.');
    }

    const parties = await loadSalesReturnParties(sr);
    const sellerGstin = parties.seller.gstin;
    const registration = parties.registration || {};
    if (sr.gstzen?.sellerGstin && sr.gstzen.sellerGstin !== sellerGstin) {
      throw new GstzenError('The Warehouse seller GSTIN changed after the first E-Invoice request.');
    }
    const sandboxProblem = sandboxGstinProblem(config, sellerGstin, parties.buyer.gstin);
    if (sandboxProblem) throw new GstzenError(sandboxProblem);
    if (!registration.enabled) {
      throw new GstzenError('Enable GSTZen for the Warehouse GST registration in Settings → GSTZen.');
    }

    const normalized = {
      invoiceDate: sr.returnDate,
      createdAt: sr.createdAt,
      netValue: sr.netValue,
      roundOff: sr.roundOff,
      payableRounding: 0,
      items: sr.items,
      toLocationId: sr.returningLocationId || sr.fromLocationId,
    };
    const { required, invoiceError, year } = invoiceEligibility(normalized, { ...parties, registration });
    if (invoiceError) throw new GstzenError(invoiceError);
    if (!required) throw new GstzenError('This Credit Note is outside the configured e-invoice mandate.');

    patch['gstzen.provider'] = 'GSTZEN';
    patch['gstzen.environment'] = config.environment;
    patch['gstzen.sellerGstin'] = sellerGstin;

    const refDocs = await loadSalesReturnInvoiceReferences(sr);
    const payload = buildSalesReturnCRN(sr, parties, refDocs);

    if (action === 'reconcileInvoice') {
      if (sr.einvoice?.status !== 'RECONCILIATION_REQUIRED') {
        throw new GstzenError('This Sales Return is not awaiting reconciliation.');
      }
      const response = recoveredInvoiceResponse(recovery || {});
      const recovered = readInvoiceResponse(response, payload, config.environment);
      await claimSalesReturnDocument(sr, payload, year, config.environment);
      operation = 'reconcileInvoice';
      patch.einvoice = { status: 'GENERATED', required: true, ...recovered };
      return patch;
    }

    if (action === 'cancelInvoice') {
      const current = sr.einvoice;
      if (current?.status !== 'GENERATED' || !current.generatedAt || Date.now() - +current.generatedAt >= 86400000) {
        throw new GstzenError('An active Credit Note IRN within 24 hours of generation is required for cancellation.');
      }
      if (safeReason.length < 3) throw new GstzenError('Enter a cancellation reason (at least 3 characters).');
      await markRequest('cancelInvoice');
      const result = await gstzenRequest('cancelInvoice', { data: payload, sellerGstin });
      if (result.IrnStatus !== 'CAN') throw providerRejection(result);
      patch.einvoice = {
        ...current,
        status: 'CANCELLED',
        cancelledAt: new Date(),
        errorCode: '',
        errorMessage: '',
      };
      return patch;
    }

    // action === 'invoice'
    if (sr.einvoice?.irn || ISSUED_STATUSES.includes(sr.einvoice?.status)) {
      throw new GstzenError(
        sr.einvoice?.status === 'RECONCILIATION_REQUIRED'
          ? 'A previous request may have already generated an IRN. Reconcile before retrying.'
          : 'An E-Invoice IRN has already been generated for this Sales Return.',
        'RECONCILIATION_REQUIRED',
      );
    }

    await claimSalesReturnDocument(sr, payload, year, config.environment);
    await markRequest('invoice');
    const result = await gstzenRequest('invoice', { data: payload, sellerGstin });
    const generated = readInvoiceResponse(result, payload, config.environment);
    patch.einvoice = {
      status: 'GENERATED',
      required: true,
      ...generated,
      errorCode: '',
      errorMessage: '',
    };
    patch['gstzen.uuid'] = result.uuid || '';
    return patch;
  } catch (error) {
    failure = error;
    const current = patch.einvoice || sr.einvoice || {};
    const status = ISSUED_STATUSES.includes(current.status) && error.kind !== 'RECONCILIATION_REQUIRED'
      ? current.status
      : (error.kind === 'RECONCILIATION_REQUIRED' ? 'RECONCILIATION_REQUIRED' : 'FAILED');
    patch.einvoice = {
      ...current,
      status,
      required: true,
      errorCode: String(error.code || ''),
      errorMessage: String(error.message || 'GSTZen E-Invoice request failed.').slice(0, 350),
    };
  } finally {
    const update = {
      $unset: { 'gstzen.lock': 1, 'gstzen.leaseUntil': 1, 'gstzen.operation': 1 },
    };
    if (Object.keys(patch).length) update.$set = patch;
    if (operation) {
      update.$push = {
        'gstzen.audit': {
          at: new Date(),
          operation,
          actor: String(actor || ''),
          reason: safeReason,
          status: patch.einvoice?.status || '',
        },
      };
    }
    await StoreSalesReturn.updateOne(filter, update);
  }

  if (failure) throw failure;
  return patch;
}

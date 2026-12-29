import { isValidObjectId } from 'mongoose';
import StoreDebitNote from '@/models/StoreDebitNote';
import StoreSalesReturn from '@/models/StoreSalesReturn';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import { screenDenial, SCREENS, ACTIONS } from '@/lib/screenPermission';
import { buildINV01 } from '@/lib/gstzen/buildINV01';
import { fetchEwayBillPdf, fetchEwayBillQr } from '@/lib/gstzen/client';
import User from '@/models/User';
import { loadInvoiceParties } from '@/lib/gstzen/invoiceMapper';
import { salesInvoiceRounding } from '@/lib/gstzen/salesInvoiceRounding';
import { gstzenReadiness, invoiceModels, processGstzenInvoice, statutoryMutationFilter, statutorySummary } from '@/lib/gstzen/service';
import { withTransaction } from '@/lib/inventory';
import { storeInvoiceAcknowledgement } from '@/lib/storeDocumentView';
import { postStoreGstRoundingJournal } from '@/lib/storeProfitSharing';
import { r2 } from '@/lib/storeSell';

export const runtime = 'nodejs';
const json = (data, status = 200) => Response.json(data, { status });
const actions = new Set(['invoice', 'ewayBill', 'refreshEwb', 'reviewEwb', 'reconcileInvoice', 'cancelInvoice', 'cancelEwb', 'applyGstRounding']);
const unregisteredStatuses = [null, 'PENDING', 'FAILED'];
const pendingReceiving = { $in: [null, '', 'pending'] };
const ewbGenerationOps = new Set(['ewayBill', 'combined', 'ewbByInvoice', 'standaloneEwb']);

async function ewayBillGeneratedBy(doc) {
  const actor = [...(doc.gstzen?.audit || [])].reverse().find(entry => ewbGenerationOps.has(entry.operation))?.actor;
  if (!actor || !isValidObjectId(actor)) return '';
  const user = await User.findById(actor).select('name email').lean().catch(() => null);
  return user?.name || user?.email || '';
}

function interstoreHasDownstreamRecords(doc) {
  return !pendingReceiving.$in.includes(doc.receivingStatus ?? null) || Boolean(doc.purchaseInvoiceId)
    || doc.items?.some(line => line.debitedQty > 0 || line.returnedQty > 0);
}

function roundingCorrection(kind, doc) {
  if (!doc.updatedAt || doc.gstzen?.lock || doc.gstzen?.ready === false
    || doc.einvoice?.irn || doc.ewayBill?.ewbNo
    || !unregisteredStatuses.includes(doc.einvoice?.status ?? null)
    || ![...unregisteredStatuses, 'NOT_APPLICABLE'].includes(doc.ewayBill?.status ?? null)) return null;
  const interstore = kind === 'interstore';
  if (interstore && (doc.status !== 'confirmed' || interstoreHasDownstreamRecords(doc)
    || doc.gstzen?.roundingJournalId || (doc.profitSharingPercent != null && !doc.journalId))) return null;
  const correction = salesInvoiceRounding(doc, { allocateLineRoundOff: interstore });
  return interstore && correction && correction.fields.taxableValue !== r2(doc.taxableValue) ? null : correction;
}

async function applyRounding({ kind, id, doc, correction, session }) {
  const { before, after, lineCount } = correction.preview;
  const filter = {
    _id: id, updatedAt: doc.updatedAt, ...statutoryMutationFilter,
    'gstzen.ready': { $ne: false },
    'einvoice.irn': { $in: [null, ''] }, 'ewayBill.ewbNo': { $in: [null, ''] },
  };
  const update = {
    $set: { ...correction.fields, 'einvoice.status': 'PENDING' },
    $unset: { 'einvoice.errorCode': 1, 'einvoice.errorMessage': 1, 'gstzen.nextAttemptAt': 1 },
    $push: { 'gstzen.audit': { at: new Date(), operation: 'applyGstRounding', status: 'PENDING', actor: String(session.id),
      reason: JSON.stringify({ lineCount, before, after }) } },
  };
  if (kind === 'sales') return (await invoiceModels.sales.updateOne(filter, update)).matchedCount > 0;

  return withTransaction(async dbSession => {
    if (!dbSession) throw new Error('Inter Store GST rounding requires a database transaction.');
    const note = await StoreDebitNote.exists({ salesInvoiceId: id, status: { $ne: 'cancelled' } }).session(dbSession);
    const returned = await StoreSalesReturn.exists({ salesInvoiceId: id }).session(dbSession);
    if (note || returned) throw new Error('A Debit Note or Sales Return already uses this invoice. Reconcile it before correcting GST.');
    const changed = await invoiceModels.interstore.updateOne({
      ...filter, status: 'confirmed', receivingStatus: pendingReceiving, purchaseInvoiceId: null,
      'gstzen.roundingJournalId': null,
      items: { $not: { $elemMatch: { $or: [{ debitedQty: { $gt: 0 } }, { returnedQty: { $gt: 0 } }] } } },
    }, update, { session: dbSession });
    if (!changed.matchedCount) return false;
    const journalId = await postStoreGstRoundingJournal(doc, correction.fields, session, dbSession);
    if (journalId) {
      await invoiceModels.interstore.updateOne({ _id: id },
        { $set: { 'gstzen.roundingJournalId': journalId } }, { session: dbSession });
    }
    return true;
  });
}

async function authorize(params, write) {
  const session = await requireSession();
  if (!session) return { error: json({ error: 'Unauthorized' }, 401) };
  const { kind, id } = await params;
  const Model = Object.hasOwn(invoiceModels, kind) && invoiceModels[kind];
  if (!Model || !isValidObjectId(id)) return { error: json({ error: 'Invoice does not exist.' }, 404) };
  await dbConnect();
  const doc = await Model.findById(id).lean();
  if (!doc) return { error: json({ error: 'Invoice does not exist.' }, 404) };
  const denied = await assertDocumentLocationAccess(session, doc, { locationKeys: write ? ['locationId'] : ['locationId', 'toLocationId'] });
  if (denied) return { error: denied };
  if (kind === 'interstore') {
    const allowedScreens = doc.billingType === 'wsp'
      ? [SCREENS.IS_WSP_BILLING, SCREENS.IS_SALES_INVOICE]
      : [SCREENS.IS_SALES_INVOICE];
    const screen = await screenDenial({
      session,
      screen: allowedScreens[0],
      label: doc.billingType === 'wsp' ? 'inter store WSP billing' : 'interstore sales invoices',
      action: write ? ACTIONS.UPDATE : ACTIONS.READ,
      businessId: doc.businessId,
    });
    if (screen && allowedScreens.length > 1) {
      const fallback = await screenDenial({
        session,
        screen: SCREENS.IS_SALES_INVOICE,
        label: 'interstore sales invoices',
        action: write ? ACTIONS.UPDATE : ACTIONS.READ,
        businessId: doc.businessId,
      });
      if (fallback) return { error: json({ error: screen.message }, 403) };
    } else if (screen) {
      return { error: json({ error: screen.message }, 403) };
    }
  }
  const canManage = ['Super Admin', 'Admin'].includes(session.role)
    && !await assertDocumentLocationAccess(session, doc, { locationKeys: ['locationId'] });
  if (write && !canManage) return { error: json({ error: 'Only authorized administrators may manage statutory documents.' }, 403) };
  return { doc, kind, id, canManage, session };
}

export async function GET(request, { params }) {
  const { doc, kind, error, canManage } = await authorize(params, false);
  if (error) return error;
  if (new URL(request.url).searchParams.get('pdf') === '1') {
    if (!doc.ewayBill?.pdfUrl || doc.ewayBill.status !== 'GENERATED') return json({ error: 'No active E-Way Bill PDF is available.' }, 404);
    try {
      const pdf = await fetchEwayBillPdf(doc.ewayBill.pdfUrl, doc.gstzen.sellerGstin, doc.gstzen.environment);
      const number = String(doc.ewayBill.ewbNo).replace(/\D/g, '');
      const disposition = new URL(request.url).searchParams.get('download') === '1' ? 'attachment' : 'inline';
      return new Response(pdf, { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `${disposition}; filename="ewb-${number}.pdf"`, 'Cache-Control': 'private, no-store' } });
    } catch {
      return json({ error: 'Unable to retrieve the E-Way Bill PDF from GSTZen.' }, 502);
    }
  }
  if (new URL(request.url).searchParams.get('qr') === '1') {
    if (!doc.ewayBill?.qrCodeUrl || doc.ewayBill.status !== 'GENERATED') return json({ error: 'No active E-Way Bill QR code is available.' }, 404);
    try {
      const asset = await fetchEwayBillQr(doc.ewayBill.qrCodeUrl, doc.gstzen.sellerGstin, doc.gstzen.environment);
      return new Response(asset.body, { headers: { 'Content-Type': asset.contentType, 'Cache-Control': 'private, no-store' } });
    } catch {
      return json({ error: 'Unable to retrieve the E-Way Bill QR code from GSTZen.' }, 502);
    }
  }
  const correction = canManage ? roundingCorrection(kind, doc) : null;
  const requiresStoreReconciliation = canManage && kind === 'interstore' && doc.einvoice?.status === 'FAILED'
    && /saved CGST .* and SGST .* differ/i.test(doc.einvoice.errorMessage || '') && interstoreHasDownstreamRecords(doc);
  const summary = statutorySummary(doc);
  if (summary.ewayBill?.status === 'GENERATED') {
    summary.ewayBill.generatedBy = await ewayBillGeneratedBy(doc);
    summary.ewayBill.hasQr = Boolean(doc.ewayBill?.qrCodeUrl);
  }
  return json({ ...summary, canManage,
    ...(doc.gstzen?.transport ? { transport: doc.gstzen.transport } : {}),
    ...(correction ? { gstRounding: { ...correction.preview, updatedAt: doc.updatedAt.toISOString() } } : {}),
    ...(requiresStoreReconciliation ? { gstRoundingBlockedReason: 'Reconcile the receiving or adjustment records before correcting GST on this invoice.' } : {}),
    readiness: await gstzenReadiness(doc),
    acknowledgement: await storeInvoiceAcknowledgement(doc.einvoice, doc.gstzen?.environment),
  });
}

export async function POST(request, { params }) {
  const { kind, id, error, doc, session } = await authorize(params, true);
  if (error) return error;
  const body = await request.json().catch(() => ({}));
  if (!actions.has(body.action)) return json({ error: 'Unsupported GSTZen action.' }, 400);
  if (body.action === 'reconcileInvoice' && body.recovery?.active !== true) {
    return json({ error: 'Verify that the IRN is active in GSTZen before importing it.' }, 422);
  }
  if (doc.gstzen?.lock) return json({ error: 'A GSTZen operation is already in progress.' }, 409);
  const current = body.action === 'invoice' ? doc.einvoice : body.action === 'ewayBill' ? doc.ewayBill : null;
  if (current?.status === 'RECONCILIATION_REQUIRED') return json({ error: 'Reconcile this document with GSTZen before resubmitting.' }, 409);
  const transport = body.action === 'ewayBill' && body.transport && typeof body.transport === 'object'
    ? Object.fromEntries(['mode', 'distance', 'transporterId', 'transporterName', 'vehicleNo', 'vehicleType', 'documentNo', 'documentDate']
      .map(key => [key, String(body.transport[key] ?? '').slice(0, 100)]))
    : undefined;
  try {
    if (body.action === 'applyGstRounding') {
      const correction = roundingCorrection(kind, doc);
      if (!correction || body.updatedAt !== doc.updatedAt.toISOString()) {
        return json({ error: 'This GST rounding preview is no longer current. Reload the invoice and review it again.' }, 409);
      }
      const parties = await loadInvoiceParties(doc);
      buildINV01({ ...doc, ...correction.fields }, parties);
      const applied = await applyRounding({ kind, id, doc, correction, session });
      if (!applied) return json({ error: 'The invoice changed. Reload it and review the correction again.' }, 409);
      return json({ ok: true });
    }
    const recovery = body.action === 'reconcileInvoice' ? {
      SignedInvoice: body.recovery?.SignedInvoice, SignedQRCode: body.recovery?.SignedQRCode,
    } : body.action === 'refreshEwb' ? { ewbNo: String(body.recovery?.ewbNo || '').slice(0, 12) } : undefined;
    const result = await processGstzenInvoice(kind, id, { action: body.action, transport, actor: String(session.id),
      reason: body.reason, recovery, ewayBillDecision: body.ewayBillDecision });
    if (result === null) return json({ error: 'The invoice is locked or has yet to finish posting.' }, 409);
    return json({ ok: true });
  } catch (err) {
    return json({ error: err.message }, 422);
  }
}

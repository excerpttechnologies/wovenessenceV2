import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import { screenDenial, SCREENS, ACTIONS } from '@/lib/screenPermission';
import { fetchEwayBillPdf } from '@/lib/gstzen/client';
import { gstzenReadiness, invoiceModels, processGstzenInvoice, statutorySummary } from '@/lib/gstzen/service';
import { storeInvoiceAcknowledgement } from '@/lib/storeDocumentView';

export const runtime = 'nodejs';
const json = (data, status = 200) => Response.json(data, { status });
const actions = new Set(['invoice', 'ewayBill', 'refreshEwb', 'reviewEwb', 'reconcileInvoice', 'cancelInvoice', 'cancelEwb']);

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
    const screen = await screenDenial({ session, screen: SCREENS.IS_SALES_INVOICE, label: 'interstore sales invoices',
      action: write ? ACTIONS.UPDATE : ACTIONS.READ, businessId: doc.businessId });
    if (screen) return { error: json({ error: screen.message }, 403) };
  }
  const canManage = ['Super Admin', 'Admin'].includes(session.role)
    && !await assertDocumentLocationAccess(session, doc, { locationKeys: ['locationId'] });
  if (write && !canManage) return { error: json({ error: 'Only authorized administrators may manage statutory documents.' }, 403) };
  return { doc, kind, id, canManage, session };
}

export async function GET(request, { params }) {
  const { doc, error, canManage } = await authorize(params, false);
  if (error) return error;
  if (new URL(request.url).searchParams.get('pdf') === '1') {
    if (!doc.ewayBill?.pdfUrl || doc.ewayBill.status !== 'GENERATED') return json({ error: 'No active E-Way Bill PDF is available.' }, 404);
    try {
      const pdf = await fetchEwayBillPdf(doc.ewayBill.pdfUrl, doc.gstzen.sellerGstin, doc.gstzen.environment);
      const number = String(doc.ewayBill.ewbNo).replace(/\D/g, '');
      return new Response(pdf, { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="ewb-' + number + '.pdf"', 'Cache-Control': 'private, no-store' } });
    } catch {
      return json({ error: 'Unable to retrieve the E-Way Bill PDF from GSTZen.' }, 502);
    }
  }
  return json({ ...statutorySummary(doc), canManage,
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

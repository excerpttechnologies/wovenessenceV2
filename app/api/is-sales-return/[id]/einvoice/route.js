import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import { screenDenial, SCREENS, ACTIONS } from '@/lib/screenPermission';
import StoreSalesReturn from '@/models/StoreSalesReturn';
import { storeInvoiceAcknowledgement } from '@/lib/storeDocumentView';
import {
  processSalesReturnEinvoice,
  salesReturnEinvoiceReadiness,
  salesReturnEinvoiceSummary,
} from '@/lib/gstzen/salesReturnEinvoice';

export const runtime = 'nodejs';

const json = (data, status = 200) => Response.json(data, { status });
const ALLOWED_ACTIONS = new Set(['invoice', 'reconcileInvoice', 'cancelInvoice']);

async function authorize(params, write) {
  const session = await requireSession();
  if (!session) return { error: json({ error: 'Unauthorized' }, 401) };
  const { id } = await params;
  if (!isValidObjectId(id)) return { error: json({ error: 'Sales Return does not exist.' }, 404) };
  await dbConnect();
  const doc = await StoreSalesReturn.findById(id).lean();
  if (!doc) return { error: json({ error: 'Sales Return does not exist.' }, 404) };

  // Strictly enforce Warehouse seller location on writes; allow linked branch read
  const locDenied = await assertDocumentLocationAccess(session, doc, {
    locationKeys: write ? ['locationId'] : ['locationId', 'returningLocationId', 'fromLocationId'],
  });
  if (locDenied) return { error: locDenied };

  const screenDenied = await screenDenial({
    session,
    screen: SCREENS.IS_SALES_RETURN,
    label: 'inter store sales returns',
    action: write ? ACTIONS.GENERATE_EINVOICE : ACTIONS.READ,
    businessId: doc.businessId,
  });
  if (screenDenied) return { error: json({ error: screenDenied.message, code: screenDenied.code }, 403) };

  const canManage = !await screenDenial({
    session,
    screen: SCREENS.IS_SALES_RETURN,
    label: 'inter store sales returns',
    action: ACTIONS.GENERATE_EINVOICE,
    businessId: doc.businessId,
  });
  const canWriteLoc = !await assertDocumentLocationAccess(session, doc, { locationKeys: ['locationId'] });
  const canGenerate = Boolean(canManage && canWriteLoc && doc.sourceType !== 'purchaseReturn' && session.role !== 'Cashier');
  if (write && !canGenerate) {
    return { error: json({ error: 'You do not have permission to generate a Credit Note E-Invoice for this Warehouse Sales Return.' }, 403) };
  }
  return { doc, id, session, canGenerate };
}

export async function GET(req, { params }) {
  const { doc, error, canGenerate } = await authorize(params, false);
  if (error) return error;

  const [summary, readiness, acknowledgement] = await Promise.all([
    salesReturnEinvoiceSummary(doc),
    salesReturnEinvoiceReadiness(doc),
    storeInvoiceAcknowledgement(doc.einvoice, doc.gstzen?.environment),
  ]);

  return json({
    ...summary,
    canGenerate,
    readiness,
    acknowledgement,
  });
}

export async function POST(req, { params }) {
  const { id, error, session } = await authorize(params, true);
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || 'invoice').trim();
  if (!ALLOWED_ACTIONS.has(action)) {
    return json({ error: 'Unsupported E-Invoice action.' }, 400);
  }

  try {
    await processSalesReturnEinvoice(id, {
      action,
      actor: String(session.id || session.email || session.name || ''),
      reason: String(body.reason || ''),
      recovery: body.recovery,
    });
    const updated = await StoreSalesReturn.findById(id).lean();
    const [summary, readiness, acknowledgement] = await Promise.all([
      salesReturnEinvoiceSummary(updated),
      salesReturnEinvoiceReadiness(updated),
      storeInvoiceAcknowledgement(updated?.einvoice, updated?.gstzen?.environment),
    ]);
    return json({
      ok: true,
      ...summary,
      readiness,
      acknowledgement,
    });
  } catch (err) {
    const status = err.code === '409' || err.kind === 'RETRY'
      ? 409
      : (err.kind === 'RECONCILIATION_REQUIRED' ? 409 : 422);
    return json({
      error: err.message || 'Could not generate Credit Note E-Invoice.',
      code: err.code || err.kind || 'EINVOICE_FAILED',
    }, status);
  }
}

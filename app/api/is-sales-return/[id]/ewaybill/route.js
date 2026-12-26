import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import { screenDenial, SCREENS, ACTIONS } from '@/lib/screenPermission';
import StoreSalesReturn from '@/models/StoreSalesReturn';
import StoreDeliveryChallan from '@/models/StoreDeliveryChallan';
import { fetchEwayBillPdf, fetchEwayBillQr } from '@/lib/gstzen/client';
import {
  loadSalesReturnEwbContext,
  processSalesReturnEwayBill,
  salesReturnEwbApplicability,
  salesReturnEwbReadiness,
  salesReturnEwbSummary,
} from '@/lib/gstzen/salesReturnEwayBill';
import { gstUqc } from '@/lib/gstzen/buildINV01';
import { r2 } from '@/lib/storeSell';

export const runtime = 'nodejs';

const json = (data, status = 200) => Response.json(data, { status });
const ALLOWED_ACTIONS = new Set(['generate', 'refreshEwb', 'cancelEwb', 'linkRdcEwb']);

function sheetParty(site) {
  return {
    name: site?.tradeName || site?.legalName || '',
    addressLine1: site?.address || '',
    addressLine2: site?.address2 || '',
    city: site?.city || '',
    state: site?.state || '',
    zipCode: site?.pin || '',
    gstin: site?.gstin || '',
  };
}

/* Barcode-wise presentation rows for ERP E-Way Bill preview & print ONLY.
   Never replaces statutory product descriptions in GSTZen/NIC payloads.
   Resolves missing barcodeNo on historical Sales Returns from linked RDC lines
   via lineId — never fabricates or falls back to print/item descriptions. */
async function buildBarcodeItemRows(sr) {
  const items = Array.isArray(sr.items) ? sr.items : [];
  const needFallback = items.some((line) => !String(line?.barcodeNo || '').trim());
  const rdcBarcodeByLineId = new Map();
  if (needFallback) {
    const rdcIds = [...new Set([
      ...(sr?.returnDeliveryChallanId ? [String(sr.returnDeliveryChallanId)] : []),
      ...(Array.isArray(sr?.returnDeliveryChallanIds) ? sr.returnDeliveryChallanIds.map(String) : []),
      ...items.map((l) => String(l?.rdcId || '')),
    ].filter(isValidObjectId))];
    if (rdcIds.length) {
      const rdcs = await StoreDeliveryChallan.find({ _id: { $in: rdcIds } })
        .select('items.lineId items.barcodeNo')
        .lean();
      for (const rdc of rdcs) {
        for (const rl of (rdc.items || [])) {
          const lid = String(rl?.lineId || '').trim();
          const bc = String(rl?.barcodeNo || '').trim();
          if (lid && bc && !rdcBarcodeByLineId.has(lid)) rdcBarcodeByLineId.set(lid, bc);
        }
      }
    }
  }
  return items.map((line, index) => {
    const qty = Number(line.qty ?? line.quantity) || 0;
    const beforeTax = r2(Number(line.beforeTax ?? line.taxableAmount ?? line.taxableValue ?? 0));
    const rate = qty > 0 ? r2(beforeTax / qty) : Number(line.unitRate || 0);
    const barcodeNo = String(
      line?.barcodeNo
      || (line?.lineId ? rdcBarcodeByLineId.get(String(line.lineId)) : '')
      || ''
    ).trim();
    return {
      key: String(line.lineId || index),
      barcodeNo,
      hsn: String(line.hsn || line.hsnCode || '').trim(),
      qty,
      uom: gstUqc(line.uom || line.unit) || String(line.uom || '').trim(),
      averageRate: rate,
      beforeTax,
    };
  });
}

function cleanTransport(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  return Object.fromEntries(
    ['mode', 'distance', 'transporterId', 'transporterName', 'vehicleNo', 'vehicleType', 'documentNo', 'documentDate']
      .map((k) => [k, String(raw[k] ?? '').trim().slice(0, 100)])
  );
}

function cleanAddress(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  return Object.fromEntries(
    ['addressLine1', 'addressLine2', 'city', 'state', 'zipCode']
      .map((k) => [k, String(raw[k] ?? '').trim().slice(0, 100)])
  );
}

async function authorize(params, write) {
  const session = await requireSession();
  if (!session) return { error: json({ error: 'Unauthorized' }, 401) };
  const { id } = await params;
  if (!isValidObjectId(id)) return { error: json({ error: 'Sales Return does not exist.' }, 404) };
  await dbConnect();
  const doc = await StoreSalesReturn.findById(id).lean();
  if (!doc) return { error: json({ error: 'Sales Return does not exist.' }, 404) };

  const locDenied = await assertDocumentLocationAccess(session, doc, {
    locationKeys: write ? ['locationId'] : ['locationId', 'returningLocationId', 'fromLocationId'],
  });
  if (locDenied) return { error: locDenied };

  const screenDenied = await screenDenial({
    session,
    screen: SCREENS.IS_SALES_RETURN,
    label: 'inter store sales returns',
    action: write ? ACTIONS.GENERATE_EWAYBILL : ACTIONS.READ,
    businessId: doc.businessId,
  });
  if (screenDenied) return { error: json({ error: screenDenied.message, code: screenDenied.code }, 403) };

  const canManage = !await screenDenial({
    session,
    screen: SCREENS.IS_SALES_RETURN,
    label: 'inter store sales returns',
    action: ACTIONS.GENERATE_EWAYBILL,
    businessId: doc.businessId,
  });
  const canWriteLoc = !await assertDocumentLocationAccess(session, doc, { locationKeys: ['locationId'] });
  const canGenerate = Boolean(canManage && canWriteLoc && doc.sourceType !== 'purchaseReturn' && session.role !== 'Cashier');
  if (write && !canGenerate) {
    return { error: json({ error: 'You do not have permission to manage E-Way Bills for this Warehouse Sales Return.' }, 403) };
  }
  return { doc, id, session, canGenerate };
}

export async function GET(req, { params }) {
  const { doc, error, canGenerate } = await authorize(params, false);
  if (error) return error;
  const sp = new URL(req.url).searchParams;

  if (sp.get('pdf') === '1' || sp.get('qr') === '1') {
    const isPdf = sp.get('pdf') === '1';
    if (!doc.ewayBill?.[isPdf ? 'pdfUrl' : 'qrCodeUrl'] || doc.ewayBill.status !== 'GENERATED') {
      return json({ error: `No active E-Way Bill ${isPdf ? 'PDF' : 'QR code'} is available.` }, 404);
    }
    try {
      const asset = isPdf
        ? await fetchEwayBillPdf(doc.ewayBill.pdfUrl, doc.gstzen.sellerGstin, doc.gstzen.environment)
        : await fetchEwayBillQr(doc.ewayBill.qrCodeUrl, doc.gstzen.sellerGstin, doc.gstzen.environment);
      if (isPdf) {
        const number = String(doc.ewayBill.ewbNo).replace(/\D/g, '');
        const disposition = sp.get('download') === '1' ? 'attachment' : 'inline';
        return new Response(asset, {
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': `${disposition}; filename="ewb-${number}.pdf"`,
            'Cache-Control': 'private, no-store',
          },
        });
      }
      return new Response(asset.body, {
        headers: { 'Content-Type': asset.contentType, 'Cache-Control': 'private, no-store' },
      });
    } catch {
      return json({ error: 'Unable to retrieve the E-Way Bill asset from GSTZen.' }, 502);
    }
  }

  let ctx = null;
  let contextError = '';
  try {
    ctx = await loadSalesReturnEwbContext(doc);
  } catch (err) {
    contextError = err.message || 'Could not load dispatch and warehouse addresses.';
  }

  const [summary, readiness, rows] = await Promise.all([
    salesReturnEwbSummary(doc),
    Promise.resolve(salesReturnEwbReadiness(doc, ctx)),
    buildBarcodeItemRows(doc),
  ]);
  const applicability = ctx
    ? salesReturnEwbApplicability(doc, ctx.parties, ctx.rdcInfo)
    : { applicable: false, required: false, reason: contextError };

  const savedTransport = summary.transport || {};
  const fromParty = ctx ? sheetParty(ctx.returningBranch) : null;
  const toParty = ctx ? sheetParty(ctx.warehouse) : null;

  return json({
    ...summary,
    canGenerate,
    readiness,
    contextError,
    applicability,
    multipleRdcs: Boolean(ctx?.rdcInfo?.rdcCount > 1),
    rdcNos: ctx?.rdcInfo?.rdcNos || [],
    existingRdcEwayBills: ctx?.rdcInfo?.existingRdcEwayBills || [],
    doc: {
      returnNo: doc.returnNo,
      returnDate: doc.returnDate,
      taxableValue: doc.taxableValue,
      igstTotal: doc.igstTotal,
      cgstTotal: doc.cgstTotal,
      sgstTotal: doc.sgstTotal,
      roundOff: doc.roundOff,
      netValue: doc.netValue,
      totalQty: doc.totalQty,
      status: doc.status,
    },
    // For EWayBillSheet physical movement display: source = Returning Branch, destination = Warehouse
    parties: ctx ? { source: fromParty, destination: toParty } : null,
    dispatchFromDefault: fromParty,
    shipToDefault: toParty,
    transport: {
      mode: savedTransport.mode || '1',
      distance: savedTransport.distance || '',
      transporterId: savedTransport.transporterId || '',
      transporterName: savedTransport.transporterName || '',
      vehicleNo: savedTransport.vehicleNo || '',
      vehicleType: savedTransport.vehicleType || 'R',
      documentNo: savedTransport.documentNo || '',
      documentDate: savedTransport.documentDate || '',
      dispatchFrom: savedTransport.dispatchFrom || fromParty || {},
      shipTo: savedTransport.shipTo || toParty || {},
    },
    itemRows: rows,
  });
}

export async function POST(req, { params }) {
  const { id, error, session } = await authorize(params, true);
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || 'generate').trim();
  if (!ALLOWED_ACTIONS.has(action)) {
    return json({ error: 'Unsupported E-Way Bill action.' }, 400);
  }

  try {
    await processSalesReturnEwayBill(id, {
      action,
      transport: cleanTransport(body.transport),
      dispatchFrom: cleanAddress(body.dispatchFrom || body.transport?.dispatchFrom),
      shipTo: cleanAddress(body.shipTo || body.transport?.shipTo),
      actor: String(session.id || session.email || ''),
      actorName: String(session.name || session.email || ''),
      reason: String(body.reason || ''),
      cancelReasonCode: body.cancelReasonCode,
      ewbNo: String(body.ewbNo || ''),
    });
    const updated = await StoreSalesReturn.findById(id).lean();
    const ctx = await loadSalesReturnEwbContext(updated).catch(() => null);
    const summary = await salesReturnEwbSummary(updated);
    const readiness = salesReturnEwbReadiness(updated, ctx);
    const applicability = ctx ? salesReturnEwbApplicability(updated, ctx.parties, ctx.rdcInfo) : null;
    return json({
      ok: true,
      ...summary,
      readiness,
      applicability,
    });
  } catch (err) {
    const status = err.code === '409' || err.kind === 'RETRY' || err.kind === 'RECONCILIATION_REQUIRED'
      ? 409
      : 422;
    return json({
      error: err.message || 'Could not process Sales Return E-Way Bill.',
      code: err.code || err.kind || 'EWB_FAILED',
    }, status);
  }
}

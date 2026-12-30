import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import Grt from '@/models/Grt';
import User from '@/models/User';
import { requireSession } from '@/lib/session';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import { screenDenialAnyAction, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { fetchEwayBillPdf, fetchEwayBillQr } from '@/lib/gstzen/client';
import { loadGrtEwbContext, generateGrtEwayBill, grtEwbReadiness } from '@/lib/gstzen/grtEwayBill';
import { transportDetails } from '@/lib/gstzen/invoiceMapper';
import { gstUqc } from '@/lib/gstzen/buildINV01';
import { r2 } from '@/lib/storeSell';

export const runtime = 'nodejs';
const json = (data, status = 200) => Response.json(data, { status });

/* Roles & Permissions (17-10-2026), Purchase > GRT: judged against the
   record's own business. Returns a 403 Response or null. */
async function authorize(params, write) {
  const session = await requireSession();
  if (!session) return { error: json({ error: 'Unauthorized' }, 401) };
  const { id } = await params;
  await dbConnect();
  const doc = isValidObjectId(id) ? await Grt.findById(id).lean() : null;
  if (!doc) return { error: json({ error: 'GRT does not exist.' }, 404) };
  const locDenied = await assertDocumentLocationAccess(session, doc);
  if (locDenied) return { error: locDenied };
  const denied = await screenDenialAnyAction({
    session, screens: [SCREENS.GRT],
    actions: write ? [PERM.UPDATE] : [PERM.READ, PERM.UPDATE],
    businessId: doc.businessId, locationId: doc.locationId, label: 'GRT',
  });
  if (denied) return { error: json({ error: denied.message, code: denied.code }, 403) };
  const canManage = !await screenDenialAnyAction({
    session, screens: [SCREENS.GRT], actions: [PERM.UPDATE],
    businessId: doc.businessId, locationId: doc.locationId, label: 'GRT',
  });
  return { doc, id, session, canManage };
}

function transportForm(input = {}) {
  return Object.fromEntries(['mode', 'distance', 'transporterId', 'transporterName', 'vehicleNo', 'vehicleType', 'documentNo', 'documentDate']
    .map((key) => [key, String(input?.[key] ?? '').slice(0, 100)]));
}

/* Compact party shape EWayBillSheet consumes (addressLine1/2, city, state,
   zipCode) - derived from the same GSTZen context the payload uses. */
function sheetParty(site) {
  return {
    name: site.legalName,
    addressLine1: site.address,
    addressLine2: site.address2,
    city: site.city,
    state: site.state,
    zipCode: site.pin,
    gstin: site.gstin === 'URP' ? '' : site.gstin,
  };
}

function itemRows(grt) {
  return (Array.isArray(grt.items) ? grt.items : []).map((item, index) => {
    const qty = Number(item.qty ?? item.qtyNum) || 0;
    const rate = Number(item.finalNet ?? item.purRate) || 0;
    return {
      key: String(item._id || index),
      itemName: item.supplierDescription || item.printDescription || item.itemName || item.designNo || 'Item',
      hsn: item.hsn || item.hsnCode || '',
      qty,
      uom: gstUqc(item.uom || item.uomType) || item.uom || '',
      averageRate: rate,
      beforeTax: r2(rate * qty),
    };
  });
}

async function ewayBillGeneratedBy(doc) {
  const actor = [...(doc.gstzen?.audit || [])].reverse().find((entry) => entry.operation === 'standaloneEwb')?.actor;
  if (!actor || !isValidObjectId(actor)) return '';
  const user = await User.findById(actor).select('name email').lean().catch(() => null);
  return user?.name || user?.email || '';
}

export async function GET(request, { params }) {
  const { doc, id, error, canManage } = await authorize(params, false);
  if (error) return error;
  const sp = new URL(request.url).searchParams;

  if (sp.get('pdf') === '1' || sp.get('qr') === '1') {
    const isPdf = sp.get('pdf') === '1';
    if (!doc.ewayBill?.[isPdf ? 'pdfUrl' : 'qrCodeUrl'] || doc.ewayBill.status !== 'GENERATED') {
      return json({ error: 'No active E-Way Bill ' + (isPdf ? 'PDF' : 'QR code') + ' is available.' }, 404);
    }
    try {
      const asset = isPdf
        ? await fetchEwayBillPdf(doc.ewayBill.pdfUrl, doc.gstzen.sellerGstin, doc.gstzen.environment)
        : await fetchEwayBillQr(doc.ewayBill.qrCodeUrl, doc.gstzen.sellerGstin, doc.gstzen.environment);
      if (isPdf) {
        const number = String(doc.ewayBill.ewbNo).replace(/\D/g, '');
        const disposition = sp.get('download') === '1' ? 'attachment' : 'inline';
        return new Response(asset, { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `${disposition}; filename="ewb-${number}.pdf"`, 'Cache-Control': 'private, no-store' } });
      }
      return new Response(asset.body, { headers: { 'Content-Type': asset.contentType, 'Cache-Control': 'private, no-store' } });
    } catch {
      return json({ error: 'Unable to retrieve the E-Way Bill asset from GSTZen.' }, 502);
    }
  }

  let context = null;
  let contextError = '';
  try {
    context = await loadGrtEwbContext(doc);
  } catch (err) {
    contextError = err.message;
  }
  const readiness = grtEwbReadiness(doc);
  if (context && !context.registration?.enabled) {
    readiness.registrationEnabled = false;
    readiness.blockedReason = `Enable GSTZen for seller GSTIN ${context.sellerGstin} in Settings → GSTZen.`;
  }
  const ewayBill = doc.ewayBill ? {
    status: doc.ewayBill.status, required: doc.ewayBill.required,
    ewbNo: doc.ewayBill.ewbNo, generatedAt: doc.ewayBill.generatedAt,
    validTill: doc.ewayBill.validTill, distance: doc.ewayBill.distance,
    errorMessage: doc.ewayBill.errorMessage, errorCode: doc.ewayBill.errorCode,
    generatedBy: await ewayBillGeneratedBy(doc),
    hasQr: Boolean(doc.ewayBill.qrCodeUrl),
    hasPdf: Boolean(doc.ewayBill.pdfUrl),
  } : null;

  return json({
    canManage,
    environment: doc.gstzen?.environment || readiness.environment,
    transport: doc.gstzen?.transport || {},
    readiness,
    ewayBill,
    doc: {
      grtNo: doc.grtNo, grtDate: doc.grtDate, supplierName: doc.supplierName || context?.buyer?.legalName || '',
      qty: doc.qty, itemCount: doc.itemCount ?? (Array.isArray(doc.items) ? doc.items.length : 0),
      taxable: doc.taxable, gst: doc.gst, netAmount: doc.netAmount,
      vendorGstNo: doc.vendorGstNo,
    },
    parties: context ? {
      source: { ...sheetParty(context.dispatch), mobile: context.printContact },
      destination: sheetParty(context.buyer),
      seller: sheetParty(context.seller),
      buyer: sheetParty(context.buyer),
    } : null,
    itemRows: itemRows(doc),
    contextError,
  });
}

export async function POST(request, { params }) {
  const { id, error, session } = await authorize(params, true);
  if (error) return error;
  const body = await request.json().catch(() => ({}));
  if (body.action !== 'generate') return json({ error: 'Unsupported E-Way Bill action.' }, 400);
  try {
    const form = transportForm(body.transport);
    await generateGrtEwayBill(id, {
      transport: Object.values(form).some((value) => value) ? form : undefined,
      actor: String(session.id),
    });
    return json({ ok: true });
  } catch (err) {
    return json({ error: err.message, code: err.code || '' }, err.kind === 'RECONCILIATION_REQUIRED' ? 409 : 422);
  }
}

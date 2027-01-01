import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import SalesInvoice from '@/models/SalesInvoice';
import Upstream from '@/models/DeliveryChallan';
import { requireSession } from '@/lib/session';
import { resolveRefLabels } from '@/lib/refLabels';
import { validate, escapeRegex } from '@/lib/validate';
import { nextDocNumber } from '@/lib/docnumber';
import { FORM } from '@/app/admin/transaction/sell/salesinvoice/form';
import { normaliseSalesChannel } from '@/lib/salesChannel';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { gstzenQueueFields, makeInvoiceReady, statutorySummary } from '@/lib/gstzen/service';
import { salesInvoiceRounding } from '@/lib/gstzen/salesInvoiceRounding';
import { startGstzenAfterPosting } from '@/lib/autoEinvoice';
import { withTransaction } from '@/lib/inventory';
import { r2 } from '@/lib/storeSell';
import { ChallanStockError, challanStockResponse, guardInvoiceBarcodes } from '@/lib/deliveryChallanReservations';

/* header fields AND the totals rows - the totals card holds real stored
   numbers (taxable value, round off, net value, the editable discounts).
   Leaving them out meant validate() silently dropped them on every save. */
const FIELDS = (FORM.cards || []).flatMap((c) => {
  if (c.type === 'fields') return c.fields || [];
  if (c.type === 'totals') {
    return (c.rows || []).flatMap((r) => [
      ...(r.value ? [{ k: r.value, label: r.label, type: 'number' }] : []),
      ...(r.input ? [{ k: r.input, label: r.label, type: 'number', def: 0 }] : []),
    ]);
  }
  return [];
});

/* /api/sell-salesinvoice - list + create. */

const json = (d, s = 200) => Response.json(d, { status: s });
const PER_PAGE = 10;

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: sp.get('business'),
    locationId: sp.get('location'),
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  const page = Math.max(1, Number(sp.get('page') || 1));
  const perPage = Math.min(500, Number(sp.get('perPage') || PER_PAGE));

  const filter = {};
  if (scope.businessFilter) filter.businessId = scope.businessFilter;
  if (scope.locationFilter) filter.locationId = scope.locationFilter;
  const y = sp.get('finYear'); if (y) filter.finYear = y;
  /* Sales Invoice picks challans for ONE customer - the old API ignored this */
  const cus = sp.get('customerId'); if (cus && isValidObjectId(cus)) filter.customerId = cus;

  const from = sp.get('startDate');
  const to = sp.get('endDate');
  if (from) filter.createdAt = { ...(filter.createdAt || {}), $gte: new Date(from) };
  if (to) filter.createdAt = { ...(filter.createdAt || {}), $lte: new Date(to + 'T23:59:59') };

  /* "unconverted" upstream documents: a GRC with no purchase invoice yet, a
     GRT with no debit note yet. $eq: null matches missing AND null - passing
     '' here would be cast against an ObjectId path and throw. */
  const unconverted = sp.get('unconverted');
  if (unconverted) filter[unconverted] = { $eq: null };

  const search = (sp.get('search') || '').trim();
  if (search) {
    const rx = { $regex: escapeRegex(search), $options: 'i' };
    filter.$or = [{ salesInvoiceNo: rx }];
  }

  const total = await SalesInvoice.countDocuments(filter);
  const rows = await SalesInvoice.find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * perPage)
    .limit(perPage)
    .lean();

  return json({
    rows: rows.map(({ gstzen, einvoice, ewayBill, ...r }) => ({
      ...r, _id: String(r._id), statutory: statutorySummary({ gstzen, einvoice, ewayBill }),
    })),
    labels: await resolveRefLabels(rows),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / perPage)),
    perPage,
  });
}

export async function POST(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const body = await req.json();
  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: body.business,
    locationId: body.location,
  });
  if (!scope.ok) return scopeErrorResponse(scope);
  if (!scope.access.unrestricted && !scope.locationId) {
    return json({ error: 'Please select an authorized location.', code: 'LOCATION_REQUIRED' }, 422);
  }

  const { errors, doc, ok } = validate(FIELDS, body.data || {});
  if (!ok) return json({ errors }, 422);
  if (scope.businessId) doc.businessId = scope.businessId;
  if (scope.locationId) doc.locationId = scope.locationId;
  if (body.finYear) doc.finYear = body.finYear;

  if (Array.isArray(body.data?.items)) doc.items = body.data.items;
  try {
    await guardInvoiceBarcodes(doc.items || [], doc);
  } catch (err) {
    if (err instanceof ChallanStockError) return challanStockResponse(err);
    throw err;
  }
  /* The form does not offer it yet, but the API accepts the same attribution
     rule the till uses, so an integration can tag a sales invoice too. */
  doc.salesChannel = normaliseSalesChannel(body.data?.salesChannel);

  /* stamp the upstream document so it stops appearing as unconverted */
  const sourceIds = Array.isArray(body.data?.sourceIds)
    ? body.data.sourceIds
    : (body.data?.sourceIds ? [body.data.sourceIds] : []);
  const queue = gstzenQueueFields({ ready: false });
  if (queue.gstzen && sourceIds.length) {
    const ids = [...new Set(sourceIds.map(String))];
    if (!ids.every(isValidObjectId)) return json({ error: 'One or more delivery challans are invalid.' }, 422);
    const filter = { _id: { $in: ids }, businessId: doc.businessId, locationId: doc.locationId,
      customerId: doc.customerId, salesInvoiceId: null };
    try {
      const posted = await withTransaction(async dbSession => {
        if (!dbSession) throw new Error('Posting invoices from delivery challans requires a database transaction.');
        const challans = await Upstream.find(filter).session(dbSession).lean();
        if (challans.length !== ids.length) throw new Error('One or more delivery challans have already been billed or belong to another customer or location.');
        const values = Object.fromEntries(['taxableValue', 'roundOff', 'netValue'].flatMap(field =>
          doc[field] == null && challans.every(challan => typeof challan[field] === 'number')
            ? [[field, r2(challans.reduce((sum, challan) => sum + challan[field], 0))]] : []));
        const invoice = {
          ...doc, ...values, ...gstzenQueueFields(), deliveryChallanIds: ids,
          deliveryChallanNo: challans.map(challan => challan.deliveryChallanNo).filter(Boolean).join(', '),
          items: doc.items?.length ? doc.items : challans.flatMap(challan => challan.items || []),
        };
        await guardInvoiceBarcodes(invoice.items, doc, dbSession);
        if (!invoice.salesInvoiceNo) {
          invoice.salesInvoiceNo = await nextDocNumber(SalesInvoice, 'salesInvoiceNo', "Sales Invoice", {
            businessId: doc.businessId, locationId: doc.locationId, finYear: doc.finYear,
          }, dbSession);
        }
        const [created] = await SalesInvoice.create([{
          ...invoice, ...salesInvoiceRounding(invoice)?.fields,
        }], { session: dbSession });
        const claim = await Upstream.updateMany(filter, { $set: { salesInvoiceId: created._id } }, { session: dbSession });
        if (claim.modifiedCount !== ids.length) throw new Error('A delivery challan was changed while the invoice was posting.');
        return created;
      });
      startGstzenAfterPosting('sales', posted._id);
      return json({ ok: true, id: String(posted._id) });
    } catch (error) {
      if (error instanceof ChallanStockError) return challanStockResponse(error);
      return json({ error: error.message }, 409);
    }
  }
  if (sourceIds.length) {
    const upstream = await Upstream.find({
      _id: { $in: sourceIds.filter(isValidObjectId) }, businessId: doc.businessId, locationId: doc.locationId,
    }).select('items').lean();
    try {
      await guardInvoiceBarcodes(upstream.flatMap(challan => challan.items || []), doc);
    } catch (err) {
      if (err instanceof ChallanStockError) return challanStockResponse(err);
      throw err;
    }
  }
  /* document number from the Doc Setup master */
  if (!doc.salesInvoiceNo) {
    doc.salesInvoiceNo = await nextDocNumber(SalesInvoice, 'salesInvoiceNo', "Sales Invoice", {
      businessId: doc.businessId, locationId: doc.locationId, finYear: doc.finYear,
    });
  }
  const created = await SalesInvoice.create({ ...doc, ...queue, ...salesInvoiceRounding(doc)?.fields });

  if (sourceIds.length) {
    await Upstream.updateMany(
      { _id: { $in: sourceIds.filter(Boolean) } },
      { $set: { salesInvoiceId: created._id } }
    );
  }

  await makeInvoiceReady(SalesInvoice, created);
  startGstzenAfterPosting('sales', created._id);
  return json({ ok: true, id: String(created._id) });
}

import dbConnect from '@/lib/db';
import SalesInvoice from '@/models/SalesInvoice';
import { requireSession } from '@/lib/session';
import { validate } from '@/lib/validate';
import { FORM } from '@/app/admin/transaction/sell/salesinvoice/form';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import { statutoryMutationFilter, statutorySummary } from '@/lib/gstzen/service';
import { savedInvoiceLines } from '@/lib/gstzen/buildINV01';
import { salesInvoiceRounding } from '@/lib/gstzen/salesInvoiceRounding';
import { loadInvoiceParties } from '@/lib/gstzen/invoiceMapper';
import { storeInvoiceAcknowledgement } from '@/lib/storeDocumentView';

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

/* /api/sell-salesinvoice/<id> - read one, update, delete. */

const json = (d, s = 200) => Response.json(d, { status: s });

export async function GET(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  const doc = await SalesInvoice.findById(id).lean();
  if (!doc) return json({ doc: null }, 404);
  const locDenied = await assertDocumentLocationAccess(session, doc);
  if (locDenied) return locDenied;
  const { gstzen, einvoice, ewayBill, ...invoice } = doc;
  const statutory = statutorySummary(doc);
  if (new URL(req.url).searchParams.get('documentView') === '1') {
    try {
      const { seller, buyer } = await loadInvoiceParties(doc);
      const items = savedInvoiceLines(doc.items).map(line => ({
        ...line, gstMode: Number(line.igst ?? line.igstAmount) > 0 ? 'igst' : 'cgst_sgst',
      }));
      const party = row => ({ name: row.legalName, businessPrintName: row.tradeName,
        addressLine1: row.address, addressLine2: row.address2, city: row.city, zipCode: row.pin, gstin: row.gstin });
      return json({ doc: { ...invoice, items, invoiceNo: doc.salesInvoiceNo, invoiceDate: doc.createdAt,
        deliveryChallanNos: [doc.deliveryChallanNo].filter(Boolean) }, parties: { seller: party(seller), buyer: party(buyer) },
      acknowledgement: await storeInvoiceAcknowledgement(einvoice, gstzen?.environment), statutory });
    } catch {
      return json({ error: 'The saved invoice business or location could not be resolved for printing.' }, 422);
    }
  }
  return json({ doc: { ...invoice, _id: String(doc._id), statutory } });
}

export async function PUT(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  const body = await req.json();
  await dbConnect();

  const existing = await SalesInvoice.findById(id).select('businessId locationId').lean();
  if (!existing) return json({ error: 'Not found' }, 404);
  const locDenied = await assertDocumentLocationAccess(session, existing);
  if (locDenied) return locDenied;

  const { errors, doc, ok } = validate(FIELDS, body.data || {});
  if (!ok) return json({ errors }, 422);

  if (Array.isArray(body.data?.items)) doc.items = body.data.items;

  /* never overwrite the document number on edit */
  delete doc.salesInvoiceNo;

  const correction = salesInvoiceRounding(doc);
  const update = {
    $set: { ...doc, ...correction?.fields },
    ...(doc.items && !correction ? { $unset: { cgstTotal: 1, sgstTotal: 1 } } : {}),
  };
  const updated = await SalesInvoice.findOneAndUpdate({ _id: id, ...statutoryMutationFilter }, update, { new: true, runValidators: true });
  if (!updated) return json({ error: 'Statutory registration blocks editing this invoice.' }, 409);

  return json({ ok: true, id });
}

export async function DELETE(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  const existing = await SalesInvoice.findById(id).select('businessId locationId').lean();
  if (existing) {
    const locDenied = await assertDocumentLocationAccess(session, existing);
    if (locDenied) return locDenied;
  }

  const removed = await SalesInvoice.findOneAndDelete({ _id: id, ...statutoryMutationFilter });
  if (existing && !removed) return json({ error: 'Statutory registration blocks deleting this invoice.' }, 409);
  return json({ ok: true });
}

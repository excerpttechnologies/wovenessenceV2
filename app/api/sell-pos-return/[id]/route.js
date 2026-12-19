// import { cashierPosDocument } from '@/lib/cashierData';
// import { isCashierRole } from '@/lib/roles';
// import dbConnect from '@/lib/db';
// import PosReturn from '@/models/PosReturn';
// import { requireSession } from '@/lib/session';
// import { validate } from '@/lib/validate';
// import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
// import { assertDocumentLocationAccess } from '@/lib/locationAccess';
// import { assertCashierDocumentAccess } from '@/lib/posOwnership';

// const POS_RETURN = { screen: SCREENS.POS_RETURN, label: 'POS returns' };
// const FIELDS = [];

// /* /api/sell-pos-return/<id> - read one, update, delete. */

// const json = (d, s = 200) => Response.json(d, { status: s });

// export async function GET(req, { params }) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);

//   const { id } = await params;
//   await dbConnect();

//   const doc = await PosReturn.findById(id).lean();
//   if (!doc) return json({ doc: null }, 404);

//   const locDenied = await assertDocumentLocationAccess(session, doc);
//   if (locDenied) return locDenied;
//   const ownerDenied = assertCashierDocumentAccess(session, doc, 'processedByUserId');
//   if (ownerDenied) return ownerDenied;

//   /* Scoped to the credit note's own business, not to whichever business the
//      screen happens to be switched to - otherwise a restricted role could read
//      a neighbouring branch's refund through the company selector. */
//   const denied = await screenDenial({
//     session, ...POS_RETURN, action: PERM.READ, businessId: doc.businessId,
//   });
//   if (denied) return json({ error: denied.message, code: denied.code }, 403);

//   return json({ doc: { ...(isCashierRole(session.role) ? cashierPosDocument(doc) : doc), _id: String(doc._id) } });
// }

// export async function PUT(req, { params }) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);

//   const { id } = await params;
//   const body = await req.json();
//   await dbConnect();

//   /* Before validate(), and scoped on the stored record rather than on the
//      body, so the caller cannot name a business it may edit and then save over
//      one it may not. */
//   const target = await PosReturn.findById(id).select('businessId locationId').lean();
//   if (!target) return json({ error: 'Not found' }, 404);

//   const locDenied = await assertDocumentLocationAccess(session, target);
//   if (locDenied) return locDenied;

//   const denied = await screenDenial({
//     session, ...POS_RETURN, action: PERM.UPDATE, businessId: target.businessId,
//   });
//   if (denied) return json({ error: denied.message, code: denied.code }, 403);

//   const { errors, doc, ok } = validate(FIELDS, body.data || {});
//   if (!ok) return json({ errors }, 422);

//   if (Array.isArray(body.data?.items)) doc.items = body.data.items;

//   /* never overwrite the document number on edit */
//   delete doc.invoiceNo;

//   const updated = await PosReturn.findByIdAndUpdate(id, doc, { new: true, runValidators: true });
//   if (!updated) return json({ error: 'Not found' }, 404);

//   return json({ ok: true, id });
// }

// export async function DELETE(req, { params }) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);

//   const { id } = await params;
//   await dbConnect();

//   const target = await PosReturn.findById(id).select('businessId locationId').lean();
//   if (!target) return json({ ok: true });

//   const locDenied = await assertDocumentLocationAccess(session, target);
//   if (locDenied) return locDenied;

//   const denied = await screenDenial({
//     session, ...POS_RETURN, action: PERM.DELETE, businessId: target.businessId,
//   });
//   if (denied) return json({ error: denied.message, code: denied.code }, 403);

//   await PosReturn.findByIdAndDelete(id);
//   return json({ ok: true });
// }
import { cashierPosDocument } from '@/lib/cashierData';
import { isCashierRole } from '@/lib/roles';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import PosReturn from '@/models/PosReturn';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import { Customer } from '@/lib/contacts';
import { requireSession } from '@/lib/session';
import { validate } from '@/lib/validate';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import { assertCashierDocumentAccess } from '@/lib/posOwnership';
import { assertCashierHistoryAccess } from '@/lib/posHistory';

const POS_RETURN = { screen: SCREENS.POS_RETURN, label: 'POS returns' };
const FIELDS = [];

/* /api/sell-pos-return/<id> - read one, update, delete. */

const json = (d, s = 200) => Response.json(d, { status: s });

export async function GET(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  if (!isValidObjectId(id)) return json({ error: 'Invalid POS return ID.' }, 400);
  await dbConnect();

  const doc = await PosReturn.findById(id).lean();
  if (!doc) return json({ doc: null }, 404);

  const locDenied = await assertDocumentLocationAccess(session, doc);
  if (locDenied) return locDenied;
  const ownerDenied = await assertCashierHistoryAccess(session, doc, 'processedByUserId');
  if (ownerDenied) return ownerDenied;

  /* Scoped to the credit note's own business, not to whichever business the
     screen happens to be switched to - otherwise a restricted role could read
     a neighbouring branch's refund through the company selector. */
  const denied = await screenDenial({
    session, ...POS_RETURN, action: PERM.READ, businessId: doc.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const result = { ...(isCashierRole(session.role) ? cashierPosDocument(doc) : doc), _id: String(doc._id) };
  if (new URL(req.url).searchParams.get('print') !== '1') return json({ doc: result });

  // The return's own branch supplies the letterhead, including for returns
  // without a parent invoice or when the cashier cannot read the parent sale.
  const letterhead = 'name businessPrintName addressLine1 addressLine2 city state zipCode gstin';
  const [business, location, customer] = await Promise.all([
    doc.businessId ? Business.findById(doc.businessId).select(letterhead).lean() : null,
    doc.locationId ? CompanyLocation.findById(doc.locationId).select(`${letterhead} landmark`).lean() : null,
    doc.customerId ? Customer.findOne({ _id: doc.customerId, contactKind: 'Customer' })
      .select('contactId businessName firstName middleName lastName').lean() : null,
  ]);
  return Response.json({
    doc: result,
    print: {
      businessName: business?.businessPrintName || business?.name || location?.businessPrintName || '',
      locationName: location?.name || location?.businessPrintName || '',
      address: [
        location?.addressLine1 || business?.addressLine1,
        location?.addressLine2 || business?.addressLine2,
        location?.landmark,
        location?.city || business?.city,
        location?.state || business?.state,
        location?.zipCode || business?.zipCode,
      ].filter(Boolean).join(', '),
      gstin: location?.gstin || business?.gstin || '',
      customerCode: doc.customerCode || customer?.contactId || '',
      customerName: doc.customerName || customer?.businessName
        || [customer?.firstName, customer?.middleName, customer?.lastName].filter(Boolean).join(' '),
    },
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function PUT(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  const body = await req.json();
  await dbConnect();

  /* Before validate(), and scoped on the stored record rather than on the
     body, so the caller cannot name a business it may edit and then save over
     one it may not. */
  const target = await PosReturn.findById(id).select('businessId locationId date totalAmount amendedAt processedByUserId').lean();
  if (!target) return json({ error: 'Not found' }, 404);

  const locDenied = await assertDocumentLocationAccess(session, target);
  if (locDenied) return locDenied;
  const ownerDenied = assertCashierDocumentAccess(session, target, 'processedByUserId');
  if (ownerDenied) return ownerDenied;

  const denied = await screenDenial({
    session, ...POS_RETURN, action: PERM.UPDATE, businessId: target.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const { errors, doc, ok } = validate(FIELDS, body.data || {});
  if (!ok) return json({ errors }, 422);

  if (Array.isArray(body.data?.items)) doc.items = body.data.items;

  /* never overwrite the document number on edit */
  delete doc.invoiceNo;

  /* GSTR-1 CDNRA - remember the note as first issued, and when it was
     edited. Only the first edit records the original. (user, 11-12-2026) */
  doc.amendedAt = new Date();
  if (!target.amendedAt) {
    doc.originalDate = target.date || null;
    doc.originalTotalAmount = Number(target.totalAmount || 0);
  }

  const updated = await PosReturn.findByIdAndUpdate(id, doc, { new: true, runValidators: true });
  if (!updated) return json({ error: 'Not found' }, 404);

  return json({ ok: true, id });
}

export async function DELETE(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  const target = await PosReturn.findById(id).select('businessId locationId processedByUserId').lean();
  if (!target) return json({ ok: true });

  const locDenied = await assertDocumentLocationAccess(session, target);
  if (locDenied) return locDenied;
  const ownerDenied = assertCashierDocumentAccess(session, target, 'processedByUserId');
  if (ownerDenied) return ownerDenied;

  const denied = await screenDenial({
    session, ...POS_RETURN, action: PERM.DELETE, businessId: target.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  await PosReturn.findByIdAndDelete(id);
  return json({ ok: true });
}

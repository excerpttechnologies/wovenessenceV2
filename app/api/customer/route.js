// import { isValidObjectId } from 'mongoose';
// import dbConnect from '@/lib/db';
// import { Customer } from '@/lib/contacts';
// import { requireSession } from '@/lib/session';
// import { resolveRefLabels } from '@/lib/refLabels';
// import { validate, escapeRegex } from '@/lib/validate';
// import { TABS } from '@/app/admin/contact/customer/tabs';

// import ContactType from '@/models/ContactType';
// import { nextContactId } from '@/lib/contactId';
// import { isContactTypeApplicable } from '@/lib/contactTypeApplicability';

// const FIELDS = TABS.flatMap((t) => (t.sections || []).flatMap((s) => [
//   ...(s.fields || []),
//   ...(s.toggle ? [{ k: s.toggle.k, label: s.toggle.label, type: 'checkbox' }] : []),
// ]));

// /* /api/customer - list + create. */

// const json = (d, s = 200) => Response.json(d, {
//   status: s,
//   headers: { 'Cache-Control': 'no-store' },
// });
// const PER_PAGE = 10;
// /* The POS quick-add contract. Anything not named here is dropped on save, so
//    this list has to stay in step with the dialog in components/PosTill.jsx -
//    a field the form offers but this omits saves silently as blank.

//    Widened to cover the whole Basic Information tab of the full customer form
//    (short name, DOB, gender, and the complete billing block) because the till's
//    dialog now mirrors that layout. Still deliberately excludes the Sales and
//    Financial tabs and the shipping block - the counter does not collect them. */
// const QUICK_FIELDS = FIELDS.filter((field) => [
//   'typeId', 'businessType', 'gstNo', 'businessName', 'shortName',
//   'prefix', 'firstName', 'middleName', 'lastName', 'dob', 'gender',
//   'billingAddressLine1', 'billingAddressLine2', 'billingCity', 'billingState',
//   'billingCountry', 'billingDistrict', 'billingTaluk', 'billingZipCode',
//   'billingMobile', 'billingAlternateContactNumber', 'billingLandline', 'billingFax',
//   'billingEmail', 'billingEmail2', 'billingWebsiteUrl',
//   'additionalDetails',
// ].includes(field.k));

// export async function GET(req) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);

//   const sp = new URL(req.url).searchParams;
//   await dbConnect();

//   const page = Math.max(1, Number(sp.get('page') || 1));
//   const perPage = Math.min(500, Number(sp.get('perPage') || PER_PAGE));
//   const search = (sp.get('search') || '').trim();

//   const filter = {};
//   const b = sp.get('business'); if (b && isValidObjectId(b)) filter.businessId = b;
//   /* pinned server-side so the discriminator can't be spoofed */
//   filter.contactKind = 'Customer';

//   if (search) {
//     const rx = { $regex: escapeRegex(search), $options: 'i' };
//     filter.$or = [{ gstNo: rx }, { businessName: rx }, { shortName: rx }, { firstName: rx }, { middleName: rx }, { lastName: rx }, { userName: rx }, { billingAddressLine1: rx }, { billingMobile: rx }, { billingAlternateContactNumber: rx }];
//   }

//   const total = await Customer.countDocuments(filter);
//   const rows = await Customer.find(filter)
//     .sort({ createdAt: -1 })
//     .skip((page - 1) * perPage)
//     .limit(perPage)
//     .lean();

//   return json({
//     rows: rows.map((r) => ({ ...r, _id: String(r._id) })),
//     labels: await resolveRefLabels(rows),
//     total,
//     page,
//     pages: Math.max(1, Math.ceil(total / perPage)),
//     perPage,
//   });
// }

// export async function POST(req) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);

//   const body = await req.json();
//   await dbConnect();

//   /* POS quick-add deliberately omits the full customer page's sales and
//      ledger tabs. Keep that smaller contract explicit instead of making those
//      fields optional for every customer submission. */
//   const fields = body.quick ? QUICK_FIELDS : FIELDS;
//   const quickData = body.quick
//     ? { priceList: 'ON RSP', openingBalance: 0, ...(body.data || {}) }
//     : body.data || {};
//   const { errors, doc, ok } = validate(fields, quickData);
//   if (!ok) return json({ errors }, 422);
//   if (body.business && isValidObjectId(body.business)) doc.businessId = body.business;

//   /* stamped here, never taken from the client */
//   doc.contactKind = 'Customer';
//   doc.contactId = await nextContactId(ContactType, doc.typeId, customerLocId);

//   const created = await Customer.create(doc);
//   return json({
//     ok: true,
//     id: String(created._id),
//     customer: {
//       _id: String(created._id),
//       businessId: created.businessId ? String(created.businessId) : '',
//       contactKind: created.contactKind,
//       contactId: created.contactId,
//       businessName: created.businessName || '',
//       firstName: created.firstName || '',
//       lastName: created.lastName || '',
//       billingMobile: created.billingMobile || '',
//     },
//   });
// }




//sagar


import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { Customer } from '@/lib/contacts';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import { cashierCustomerDocument } from '@/lib/cashierData';
import { isCashierRole } from '@/lib/roles';
import { requireSession } from '@/lib/session';
import { resolveRefLabels } from '@/lib/refLabels';
import { validate, escapeRegex } from '@/lib/validate';
import { normalizePhone, isPhoneSearch } from '@/lib/phone';
import { TABS } from '@/app/admin/contact/customer/tabs';

import ContactType from '@/models/ContactType';
import { ROLES } from '@/models/User';
import { nextContactId } from '@/lib/contactId';
import { isContactTypeApplicable } from '@/lib/contactTypeApplicability';
import { screenDenial, screenDenialAnyAction, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { sortedPage } from '@/lib/listSort';
import { validateCustomerLoyaltySettings } from '@/lib/loyalty';

const CUSTOMER = { screen: SCREENS.CUSTOMER, label: 'customers' };
const POS = { screen: SCREENS.POS, label: 'POS' };

const FIELDS = TABS.flatMap((t) => (t.sections || []).flatMap((s) => [
  ...(s.fields || []),
  ...(s.toggle ? [{ k: s.toggle.k, label: s.toggle.label, type: 'checkbox' }] : []),
]));

/* /api/customer - list + create. */

const json = (d, s = 200) => Response.json(d, {
  status: s,
  headers: { 'Cache-Control': 'no-store' },
});
const PER_PAGE = 10;
/* The POS quick-add contract. Anything not named here is dropped on save, so
   this list has to stay in step with the dialog in components/PosTill.jsx -
   a field the form offers but this omits saves silently as blank.

   Widened to cover the whole Basic Information tab of the full customer form
   (short name, DOB, gender, and the complete billing block) because the till's
   dialog now mirrors that layout. Still deliberately excludes the Sales and
   Financial tabs and the shipping block - the counter does not collect them. */
const QUICK_FIELDS = FIELDS.filter((field) => [
  'typeId', 'businessType', 'gstNo', 'businessName', 'shortName',
  'prefix', 'firstName', 'middleName', 'lastName', 'dob', 'gender',
  'billingAddressLine1', 'billingAddressLine2', 'billingCity', 'billingState',
  'billingCountry', 'billingDistrict', 'billingTaluk', 'billingZipCode',
  'billingMobile', 'billingAlternateContactNumber', 'billingLandline', 'billingFax',
  'billingEmail', 'billingEmail2', 'billingWebsiteUrl',
  'additionalDetails',
].includes(field.k));

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();

  const page = Math.max(1, Number(sp.get('page') || 1));
  const perPage = Math.min(500, Number(sp.get('perPage') || PER_PAGE));
  const search = (sp.get('search') || '').trim();

  const isPosLookup = sp.get('pos') === '1';

  const scope = await resolveAuthorizedScope(session, {
    businessId: sp.get('business'),
    locationId: sp.get('location'),
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  /* POS search allows any role with POS read/create OR Customer read permission,
     while keeping Customer Master write permissions separate. */
  const denied = isPosLookup
    ? await screenDenialAnyAction({
        session,
        screens: [CUSTOMER.screen, POS.screen],
        actions: [PERM.READ, PERM.CREATE],
        businessId: scope.businessId || sp.get('business'),
        label: 'customers',
      })
    : await screenDenial({
        session, ...CUSTOMER, action: PERM.READ, businessId: scope.businessId || sp.get('business'),
      });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  /* Global Customer Visibility: active customers created in ANY of the 4
     branches or ANY company are searchable and selectable centrally while
     preserving their original creation businessId / locationIds. */
  const filter = { contactKind: 'Customer' };
  if (isPosLookup) {
    filter.status = { $nin: ['Inactive', 'inactive'] };
  }
  const typeId = (sp.get('typeId') || '').trim();
  if (typeId && isValidObjectId(typeId)) filter.typeId = typeId;

  const phoneQuery = Boolean(search && isPhoneSearch(search));
  const normDigits = phoneQuery ? normalizePhone(search) : '';
  const rawDigits = phoneQuery ? search.replace(/\D+/g, '') : '';
  let usedFastPrefixPhone = false;

  if (search) {
    if (phoneQuery && (normDigits.length >= 2 || rawDigits.length >= 2)) {
      if (normDigits.length >= 10) {
        /* Pure B-tree IXSCAN over indexed normalizedMobile / normalizedAltMobile */
        filter.$or = [
          { normalizedMobile: normDigits },
          { normalizedAltMobile: normDigits },
        ];
      } else {
        const prefixVal = normDigits || rawDigits;
        const prefixRx = { $regex: '^' + escapeRegex(prefixVal) };
        filter.$or = [
          { normalizedMobile: prefixRx },
          { normalizedAltMobile: prefixRx },
        ];
        usedFastPrefixPhone = true;
      }
    } else {
      const rx = { $regex: escapeRegex(search), $options: 'i' };
      const prefixCiRx = { $regex: '^' + escapeRegex(search), $options: 'i' };
      filter.$or = [
        { contactId: prefixCiRx },
        { contactId: rx },
        { firstName: rx },
        { middleName: rx },
        { lastName: rx },
        { businessName: rx },
        { shortName: rx },
        { gstNo: rx },
        { billingMobile: rx },
        { billingAlternateContactNumber: rx },
        { billingAddressLine1: rx },
        { userName: rx },
      ];
    }
  }

  /* Skip full-collection count & heavy ref resolution on POS autocomplete */
  let rows = isPosLookup
    ? await Customer.find(filter)
        .select('_id businessId typeId contactKind contactId businessName shortName prefix firstName middleName lastName businessType gstNo billingAddressLine1 billingAddressLine2 billingCity billingState billingCountry billingDistrict billingTaluk billingZipCode billingMobile billingAlternateContactNumber billingEmail scope locationIds createdLocationId status createdAt')
        .sort({ createdAt: -1 })
        .skip((page - 1) * perPage)
        .limit(perPage)
        .lean()
    : ((await sortedPage(Customer, filter, sp, {
        page,
        perPage,
        keys: ['businessName', 'contactId', 'firstName', 'billingMobile', 'billingEmail', 'billingAddressLine1'],
      })) ?? await Customer.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * perPage)
        .limit(perPage)
        .lean());

  /* If a partial-digit search (e.g. trailing 4 digits '1273') found nothing
     via fast B-tree prefix scan, fall back to substring phone match cleanly. */
  if (usedFastPrefixPhone && rows.length === 0 && (rawDigits.length >= 3 || normDigits.length >= 3)) {
    const anyRx = { $regex: escapeRegex(rawDigits || normDigits) };
    const fallbackFilter = {
      ...filter,
      $or: [
        { normalizedMobile: anyRx },
        { normalizedAltMobile: anyRx },
        { billingMobile: anyRx },
        { billingAlternateContactNumber: anyRx },
      ],
    };
    rows = await Customer.find(fallbackFilter)
      .select(isPosLookup ? '_id businessId typeId contactKind contactId businessName shortName prefix firstName middleName lastName businessType gstNo billingAddressLine1 billingAddressLine2 billingCity billingState billingCountry billingDistrict billingTaluk billingZipCode billingMobile billingAlternateContactNumber billingEmail scope locationIds createdLocationId status createdAt' : undefined)
      .sort({ createdAt: -1 })
      .skip((page - 1) * perPage)
      .limit(perPage)
      .lean();
  }

  const total = isPosLookup ? rows.length : await Customer.countDocuments(filter);

  const bizIds = [...new Set(rows.map((r) => r.businessId).filter(Boolean).map(String))];
  const locIds = [...new Set(rows.map((r) => r.createdLocationId).filter(Boolean).map(String))];
  const [bizDocs, locDocs] = await Promise.all([
    bizIds.length ? Business.find({ _id: { $in: bizIds } }).select('_id name shortName').lean() : [],
    locIds.length ? CompanyLocation.find({ _id: { $in: locIds } }).select('_id name shortName').lean() : [],
  ]);
  const bizNameById = new Map(bizDocs.map((b) => [String(b._id), b.shortName || b.name || '']));
  const locNameById = new Map(locDocs.map((l) => [String(l._id), l.shortName || l.name || '']));

  const cashier = isCashierRole(session.role);
  const responseRows = rows.map((r) => ({
    ...(cashier ? cashierCustomerDocument(r) : r),
    _id: String(r._id),
    businessId: r.businessId ? String(r.businessId) : '',
    createdLocationId: r.createdLocationId ? String(r.createdLocationId) : '',
    sourceBusinessName: r.businessId ? (bizNameById.get(String(r.businessId)) || '') : '',
    sourceLocationName: r.createdLocationId ? (locNameById.get(String(r.createdLocationId)) || '') : '',
    locationIds: (Array.isArray(r.locationIds) ? r.locationIds : []).map(String),
  }));
  return json({
    rows: responseRows,
    labels: isPosLookup ? {} : await resolveRefLabels(responseRows),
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

  /* POS quick-add deliberately omits the full customer page's sales and
     ledger tabs. Keep that smaller contract explicit instead of making those
     fields optional for every customer submission. */
  /* ALSO COVERS THE TILL'S QUICK-ADD (body.quick). Creating a customer is
     creating a customer wherever the form lives, so the permission that
     governs it is Customers > Create - a counter that should be able to add a
     walk-in needs that ticked for its role. Gating quick-add on the POS screen
     instead would give one question two answers.

     Asked before the fields are validated: a request that is not allowed to
     happen should be refused as not allowed. */
  const scope = await resolveAuthorizedScope(session, {
    businessId: body.business,
    locationId: body.location,
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  const denied = await screenDenial({
    session, ...CUSTOMER, action: PERM.CREATE, businessId: scope.businessId || body.business,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const fields = body.quick ? QUICK_FIELDS : FIELDS;
  const quickData = body.quick
    ? { priceList: 'ON RSP', openingBalance: 0, ...(body.data || {}) }
    : body.data || {};
  const { errors, doc, ok } = validate(fields, quickData);
  if (!ok) return json({ errors }, 422);
  if (scope.businessId) doc.businessId = scope.businessId;
  else if (body.business && isValidObjectId(body.business)) doc.businessId = body.business;

  /* Stamped here as source/audit metadata, never taken from client spoofing */
  doc.contactKind = 'Customer';
  doc.createdLocationId = (body.location && isValidObjectId(body.location))
    ? body.location
    : (scope.locationId && isValidObjectId(scope.locationId) ? scope.locationId : null);
  doc.createdBy = String(session.name || session.email || session.id || '').trim();
  doc.status = doc.status || 'Active';
  doc.billingMobile = String(doc.billingMobile || '').trim();
  doc.billingAlternateContactNumber = String(doc.billingAlternateContactNumber || '').trim();
  doc.normalizedMobile = normalizePhone(doc.billingMobile);
  doc.normalizedAltMobile = normalizePhone(doc.billingAlternateContactNumber);

  /* UNIVERSAL CUSTOMER AVAILABILITY - All customers are automatically universal
     across all businesses and locations. Availability scope and location IDs are
     no longer user-selectable and are forced to universal at the backend. */
  doc.scope = 'universal';
  doc.locationIds = [];

  /* The POS Add Customer popup defaults to this business's POS CUSTOMER
     contact type but the Type box is editable - a cashier may file the
     customer under any Customer contact type. Only an EMPTY typeId falls
     back to POS CUSTOMER; a chosen type is kept. The typeId is verified
     against the Customer contact-type master right below. */
  if (String(session.role || '').trim() === ROLES.CASHIER && !doc.typeId) {
    const typeBusinessId = scope.businessId
      || (body.business && isValidObjectId(body.business) ? String(body.business) : '');
    const posTypes = await ContactType.find({
      contactType: 'Customer',
      status: { $nin: ['Inactive', 'inactive'] },
      name: { $regex: '^\\s*pos\\b', $options: 'i' },
    }).select('_id name businessId').lean();
    /* Prefer exact "POS CUSTOMER" matching the current business, then global
       (businessId: null), then any other shared POS CUSTOMER across branches. */
    const rankPos = (t) => {
      const exact = /^\s*pos\s*customer\s*$/i.test(String(t.name || '')) ? 0 : 1;
      const owner = String(t.businessId || '');
      const scopeRank = typeBusinessId && owner === typeBusinessId ? 0 : !owner ? 1 : 2;
      return exact * 10 + scopeRank;
    };
    const posType = [...posTypes].sort((a, b) => rankPos(a) - rankPos(b) || String(a._id).localeCompare(String(b._id)))[0];
    if (posType) doc.typeId = posType._id;
  }

  /* Whatever the role, a supplied type must be a real Customer contact type
     applicable to this business/location - never trust the id the client sent. */
  const customerBizId = doc.businessId || body.business || '';
  const customerLocId = doc.createdLocationId || body.location || '';
  if (doc.typeId) {
    const typeDoc = await ContactType.findOne({ _id: doc.typeId, contactType: 'Customer' })
      .select('_id businessId applicableBusinessIds applicableLocationIds applicabilityConfigured')
      .lean();
    if (!typeDoc) {
      return json({ errors: { typeId: 'Select a valid customer type.' } }, 422);
    }
    if (!isContactTypeApplicable(typeDoc, customerBizId, customerLocId)) {
      return json({ errors: { typeId: 'Selected customer type is not applicable for this business location.' } }, 422);
    }
  }

  if (body.quick) {
    doc.loyaltyPointsApplicable = '';
    doc.loyaltyPointSchemeId = null;
  } else {
    const loyaltyCheck = await validateCustomerLoyaltySettings({
      businessId: doc.businessId || body.business,
      loyaltyPointsApplicable: doc.loyaltyPointsApplicable,
      loyaltyPointSchemeId: doc.loyaltyPointSchemeId,
    });
    if (!loyaltyCheck.ok) {
      return json({ errors: { loyaltyPointSchemeId: loyaltyCheck.error } }, 422);
    }
    doc.loyaltyPointsApplicable = loyaltyCheck.loyaltyPointsApplicable;
    doc.loyaltyPointSchemeId = loyaltyCheck.loyaltyPointSchemeId;
  }

  const mobile = String(doc.billingMobile || '').trim();
  const normMobile = doc.normalizedMobile || normalizePhone(mobile);
  if (mobile || normMobile) {
    const dupOr = [];
    if (normMobile) {
      dupOr.push({ normalizedMobile: normMobile }, { normalizedAltMobile: normMobile });
    } else if (mobile) {
      dupOr.push({ billingMobile: mobile });
    }
    const existingMatches = await Customer.find({ contactKind: 'Customer', $or: dupOr })
      .select('_id businessId createdLocationId typeId contactKind contactId businessName firstName middleName lastName billingMobile billingAlternateContactNumber billingCity billingState scope locationIds status')
      .limit(10)
      .lean();
    if (existingMatches.length > 0) {
      const mBizIds = [...new Set(existingMatches.map((m) => m.businessId).filter(Boolean).map(String))];
      const mLocIds = [...new Set(existingMatches.map((m) => m.createdLocationId).filter(Boolean).map(String))];
      const [mBizDocs, mLocDocs] = await Promise.all([
        mBizIds.length ? Business.find({ _id: { $in: mBizIds } }).select('_id name shortName').lean() : [],
        mLocIds.length ? CompanyLocation.find({ _id: { $in: mLocIds } }).select('_id name shortName').lean() : [],
      ]);
      const mBizMap = new Map(mBizDocs.map((b) => [String(b._id), b.shortName || b.name || '']));
      const mLocMap = new Map(mLocDocs.map((l) => [String(l._id), l.shortName || l.name || '']));
      const serialized = existingMatches.map((m) => ({
        ...m,
        _id: String(m._id),
        businessId: m.businessId ? String(m.businessId) : '',
        createdLocationId: m.createdLocationId ? String(m.createdLocationId) : '',
        sourceBusinessName: m.businessId ? (mBizMap.get(String(m.businessId)) || '') : '',
        sourceLocationName: m.createdLocationId ? (mLocMap.get(String(m.createdLocationId)) || '') : '',
        typeId: m.typeId ? String(m.typeId) : '',
        scope: m.scope || '',
        locationIds: (Array.isArray(m.locationIds) ? m.locationIds : []).map(String),
      }));
      return json({
        error: serialized.length > 1
          ? `${serialized.length} existing customers match this mobile number. Select the right customer instead of creating a duplicate.`
          : 'A customer with this mobile number already exists.',
        code: 'CUSTOMER_ALREADY_EXISTS',
        errors: { billingMobile: 'A customer with this mobile number already exists.' },
        existingCustomer: serialized[0],
        existingCustomers: serialized,
      }, 409);
    }
  }

  doc.contactId = await nextContactId(ContactType, doc.typeId, customerLocId);

  const created = await Customer.create(doc);
  return json({
    ok: true,
    id: String(created._id),
    customer: {
      _id: String(created._id),
      businessId: created.businessId ? String(created.businessId) : '',
      createdLocationId: created.createdLocationId ? String(created.createdLocationId) : '',
      createdBy: created.createdBy || '',
      typeId: created.typeId ? String(created.typeId) : '',
      contactKind: created.contactKind,
      contactId: created.contactId,
      businessName: created.businessName || '',
      firstName: created.firstName || '',
      lastName: created.lastName || '',
      billingMobile: created.billingMobile || '',
      normalizedMobile: created.normalizedMobile || '',
      scope: created.scope || '',
      locationIds: (Array.isArray(created.locationIds) ? created.locationIds : []).map(String),
    },
  });
}

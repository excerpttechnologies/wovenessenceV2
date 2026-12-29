import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAnyAction, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { Customer, globalContactBusinessFilter } from '@/lib/contacts';
import { getSessionLocationAccess } from '@/lib/locationAccess';
import { escapeRegex } from '@/lib/validate';

const json = (d, s = 200) => Response.json(d, { status: s });

function formatCustomerName(c) {
  const biz = String(c?.businessName || '').trim();
  const person = [c?.firstName, c?.middleName, c?.lastName].filter(Boolean).join(' ').trim();
  return biz || person || 'Customer';
}

function formatCustomerAddress(c) {
  return [
    c?.billingAddressLine1,
    c?.billingAddressLine2,
    c?.billingCity,
    c?.billingState,
    c?.billingZipCode,
  ].filter(Boolean).join(', ');
}

/**
 * GET /api/is-wsp-billing/customers?q=<search>&business=<id>
 *
 * Returns real wholesale Customer records from the existing Customer master
 * (never internal companies or branch locations).
 */
export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();

  const businessId = sp.get('business') || '';
  const denied = await screenDenialAnyAction({
    session,
    screens: [SCREENS.IS_WSP_BILLING],
    label: 'inter store WSP billing',
    actions: [PERM.READ, PERM.CREATE],
    businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const access = await getSessionLocationAccess(session);
  const bizFilter = globalContactBusinessFilter(access);

  const filter = {
    contactKind: 'Customer',
    status: { $nin: [/^inactive$/i, /^deleted$/i] },
    ...(bizFilter ? { businessId: bizFilter } : {}),
  };

  const q = (sp.get('q') || '').trim();
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [
      { businessName: rx },
      { firstName: rx },
      { lastName: rx },
      { gstNo: rx },
      { billingMobile: rx },
      { normalizedMobile: rx },
      { contactId: rx },
    ];
  }

  const docs = await Customer.find(filter)
    .select('businessName firstName middleName lastName gstNo billingMobile billingAlternateContactNumber billingAddressLine1 billingAddressLine2 billingCity billingState billingZipCode contactId')
    .sort({ businessName: 1, firstName: 1 })
    .limit(50)
    .lean();

  return json({
    customers: docs.map((c) => ({
      value: String(c._id),
      label: formatCustomerName(c),
      contactId: String(c.contactId || ''),
      gstin: String(c.gstNo || '').trim().toUpperCase(),
      phone: String(c.billingMobile || c.billingAlternateContactNumber || '').trim(),
      city: String(c.billingCity || '').trim(),
      state: String(c.billingState || '').trim(),
      zipCode: String(c.billingZipCode || '').trim(),
      address: formatCustomerAddress(c),
    })),
  });
}

import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { Customer } from '@/lib/contacts';
import ContactType from '@/models/ContactType';
import { isB2BInterstoreContactTypeName } from '@/lib/customerContactType';
import { isProfitSharingPriceList, validateProfitShareConfig } from '@/lib/profitSharePricing';
import { customerDisplayName, resolveReceivingCustomer } from '@/lib/icProfitSharing';

const json = (d, s = 200) => Response.json(d, {
  status: s,
  headers: { 'Cache-Control': 'no-store' },
});

/* /api/ic-delivery-challan/customer-pricing
   Resolves the receiving Customer Contact & Profit Sharing settings for the
   selected destination business (or explicit customerId), and lists B2B
   Interstore / Profit Sharing customers under the sending business. */
export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();

  const business = sp.get('business');
  const scope = await resolveAuthorizedScope(session, { businessId: business });
  if (!scope.ok) return scopeErrorResponse(scope);

  let denied = null;
  for (const action of [PERM.READ, PERM.CREATE, PERM.UPDATE]) {
    denied = await screenDenial({
      session,
      screen: SCREENS.IC_DELIVERY_CHALLAN,
      label: 'inter company delivery challans',
      action,
      businessId: scope.businessId || business,
    });
    if (!denied) break;
  }
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const fromBusinessId = scope.businessId || (business && isValidObjectId(business) ? business : null);
  const toBusinessId = sp.get('toBusiness');
  const customerId = sp.get('customerId');

  const resolved = await resolveReceivingCustomer({
    fromBusinessId,
    toBusinessId: toBusinessId && isValidObjectId(toBusinessId) ? toBusinessId : null,
    customerId: customerId && isValidObjectId(customerId) ? customerId : null,
  });

  // List B2B Interstore / Profit Sharing customers for optional manual override/selection
  const custFilter = { contactKind: 'Customer' };
  /* customers are shared across branches - do not narrow to the source
     business or a customer created elsewhere would never resolve */

  const allTypes = await ContactType.find({ contactType: 'Customer' }).select('_id name').lean();
  const typeMap = new Map(allTypes.map((t) => [String(t._id), String(t.name || '').trim()]));
  const b2bTypeIds = allTypes
    .filter((t) => isB2BInterstoreContactTypeName(t.name))
    .map((t) => t._id);

  const customersRaw = await Customer.find({
    ...custFilter,
    $or: [
      ...(b2bTypeIds.length ? [{ typeId: { $in: b2bTypeIds } }] : []),
      { priceList: /profit/i },
      ...(resolved.customerId && isValidObjectId(resolved.customerId) ? [{ _id: resolved.customerId }] : []),
    ],
  })
    .select('_id businessName firstName middleName lastName gstNo typeId priceList profitSharing profitSharingPercent')
    .sort({ businessName: 1 })
    .lean();

  const customers = customersRaw.map((c) => {
    const name = customerDisplayName(c) || 'Customer';
    const priceList = String(c.priceList || '').trim();
    const validation = validateProfitShareConfig({
      customerName: name,
      priceList,
      profitSharingPercent: c.profitSharingPercent,
    });
    return {
      _id: String(c._id),
      name,
      gstNo: c.gstNo || '',
      contactTypeName: typeMap.get(String(c.typeId || '')) || '',
      priceList,
      profitSharing: c.profitSharing ?? null,
      profitSharingPercent: c.profitSharingPercent ?? null,
      isProfitSharing: isProfitSharingPriceList(priceList),
      validation,
    };
  });

  return json({
    customer: {
      customerId: resolved.customerId,
      customerName: resolved.customerName,
      contactTypeName: resolved.contactTypeName,
      priceList: resolved.priceList,
      profitSharing: resolved.profitSharing,
      profitSharingPercent: resolved.profitSharingPercent,
      isProfitSharing: resolved.isProfitSharing,
      validation: resolved.validation,
    },
    customers,
  });
}

import { isValidObjectId } from 'mongoose';
import CompanyLocation from '@/models/CompanyLocation';
import {
  isRestrictedPurchaseLocationDoc,
  isRestrictedPurchaseScreen,
  PURCHASE_BRANCH_DENIED_CODE,
  PURCHASE_BRANCH_DENIED_MESSAGE,
} from '@/lib/purchaseBranchRestriction';

/* Server-side guard enforcing the JNR / C2 Purchase restriction regardless of
   role (including Admin and Super Admin). Resolves the actual CompanyLocation
   record from MongoDB. */
export async function purchaseBranchDenial({ screen, locationId }) {
  if (!isRestrictedPurchaseScreen(screen)) return null;
  if (!locationId || !isValidObjectId(String(locationId))) return null;

  const loc = await CompanyLocation.findById(locationId)
    .select('name shortCode')
    .lean();
  if (!loc) return null;

  if (isRestrictedPurchaseLocationDoc(loc)) {
    return {
      message: PURCHASE_BRANCH_DENIED_MESSAGE,
      code: PURCHASE_BRANCH_DENIED_CODE,
    };
  }
  return null;
}

export async function isRestrictedPurchaseLocationId(locationId) {
  if (!locationId || !isValidObjectId(String(locationId))) return false;
  const loc = await CompanyLocation.findById(locationId)
    .select('name shortCode')
    .lean();
  return isRestrictedPurchaseLocationDoc(loc);
}

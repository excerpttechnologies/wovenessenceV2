
import mongoose from 'mongoose';

/* E-com Scan Staff (19-12-2026) - logins for the "E-com Login" section of
   the MOBILE barcode-scan app (MOBILE_APP_UPDATED). Managed at
   /admin/staff-management/ecom-register.

   Its OWN collection `ecomScanStaff`, separate from the barcode scan staff
   (barcodeScanStaff), so the existing staff login is untouched. The mobile
   backend reads this collection for POST /api/auth/ecom-login. Images these
   users upload go to barcodeLabel.ecomImages (source 'ecom'), up to 6 per
   barcode, never replaced - for the e-commerce project.

   password = scrypt "salt:hash" from lib/auth.js hashPassword - never
   returned by the API. loginId = email or staff id, stored lowercase. */

export const LABEL_FIELD = 'name';

const EcomScanStaffSchema = new mongoose.Schema(
  {
    businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
    name: { type: String, default: '' },
    loginId: { type: String, default: '', trim: true, lowercase: true, unique: true },
    password: { type: String, default: '' },
    status: { type: String, default: 'Active' },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const EcomScanUser = mongoose.models.ecomScanStaff ||
  mongoose.model('ecomScanStaff', EcomScanStaffSchema, 'ecomScanStaff');

export default EcomScanUser;

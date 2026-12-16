
import mongoose from 'mongoose';

/* Barcode Scan Staff (16-12-2026) - logins for the MOBILE barcode-scan app
   (MOBILE_APP_UPDATED). Managed at /admin/staff-management/barcode-scan-user.

   Its OWN collection `barcodeScanStaff`: these are not ERP users and never
   sign in to the ERP. The mobile backend (MOBILE_APP_UPDATED/backend) reads
   the same collection to check the staff login.

   password = scrypt "salt:hash" from lib/auth.js hashPassword - never
   returned by the API. loginId = email or staff id, stored lowercase. */

export const LABEL_FIELD = 'name';

const BarcodeScanStaffSchema = new mongoose.Schema(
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

const BarcodeScanUser = mongoose.models.barcodeScanStaff ||
  mongoose.model('barcodeScanStaff', BarcodeScanStaffSchema, 'barcodeScanStaff');

export default BarcodeScanUser;

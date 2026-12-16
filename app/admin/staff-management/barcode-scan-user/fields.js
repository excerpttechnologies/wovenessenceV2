
/* Form fields for Barcode Scan Users (mobile barcode-scan app logins).
   app/api/barcode-scan-user/* imports this same array. */

export const FIELDS = [
  { k: "name", label: "Name", type: "text", req: true },
  { k: "loginId", label: "Email / Staff ID (used to sign in to the mobile app)", type: "text", req: true },
  {
    k: "password",
    label: "Password",
    type: "password",
    hint: "At least 6 characters. Leave blank when editing to keep the current password.",
  },
  { k: "status", label: "Status", type: "radio", req: true, def: "Active", opts: [{"v":"Active","l":"Active"},{"v":"Inactive","l":"Inactive"}] },
];

export const MIN_PASSWORD = 6;

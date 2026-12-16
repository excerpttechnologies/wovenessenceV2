
'use client';
import ListView from '@/components/ListView';

/* Barcode Scan Users - logins for the mobile barcode-scan app. */

const CONFIG = {
  title: "Barcode Scan User",
  basePath: '/admin/staff-management/',
  slugPath: "barcode-scan-user",
  endpoint: '/api/barcode-scan-user',
  pager: 'numbered',
  sortable: true,
  scope: ["business"],
  actionVariant: "icons",
  actionIcons: ["view", "edit", "delete"],
  nowrapHead: true,
  columns: [
    { k: "name", t: "Name" },
    { k: "loginId", t: "Email / Staff ID" },
    { k: "status", t: "Status" },
    { k: "lastLoginLabel", t: "Last Login" },
  ],
};

export default function BarcodeScanUserListPage() {
  return <ListView cfg={CONFIG} />;
}




'use client';
import ListView from '@/components/ListView';

/* E-com Register (19-12-2026) - logins for the mobile app's E-com Login. */

const CONFIG = {
  title: "E-com Register",
  basePath: '/admin/staff-management/',
  slugPath: "ecom-register",
  endpoint: '/api/ecom-register',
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

export default function EcomScanUserListPage() {
  return <ListView cfg={CONFIG} />;
}

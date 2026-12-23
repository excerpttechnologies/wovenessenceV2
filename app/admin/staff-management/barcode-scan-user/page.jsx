'use client';
import { useEffect, useState } from 'react';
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

/* E-com Register tab (22-12-2026) - the same list as
   /admin/staff-management/ecom-register, shown here as a second tab.
   View / Edit / Delete / Add open the existing E-com Register pages. */
const ECOM_CONFIG = {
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

const TABS = [
  { key: 'barcode', label: 'Barcode Scan User' },
  { key: 'ecom', label: 'E-com Register' },
];

export default function BarcodeScanUserListPage() {
  const [tab, setTab] = useState('barcode');

  // ?tab=ecom opens the E-com Register tab directly.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('tab') === 'ecom') setTab('ecom');
  }, []);

  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            className={tab === t.key
              ? 'btn btn-primary h-[32px] rounded-full px-4 text-[12.5px]'
              : 'btn h-[32px] rounded-full px-4 text-[12.5px] text-ink hover:border-[#22c56b] hover:text-[#0f9d57]'}
            onClick={() => setTab(t.key)}
            aria-pressed={tab === t.key}
          >
            {t.label}
          </button>
        ))}
      </div>
      <ListView key={tab} cfg={tab === 'ecom' ? ECOM_CONFIG : CONFIG} />
    </>
  );
}

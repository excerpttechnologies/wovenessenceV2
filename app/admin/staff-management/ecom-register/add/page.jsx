
'use client';
import FormView from '@/components/FormView';
import { FIELDS } from '../fields';

/* Add E-com User */

export default function AddEcomScanUserPage() {
  return (
    <FormView
      cfg={{
        title: "E-com Register",
        addTitle: "Add E-com User",
        basePath: '/admin/staff-management/',
        slugPath: "ecom-register",
        endpoint: '/api/ecom-register',
        scope: ["business"],
        fields: FIELDS,
      }}
    />
  );
}

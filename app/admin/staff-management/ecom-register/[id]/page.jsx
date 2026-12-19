'use client';
import { use } from 'react';
import FormView from '@/components/FormView';
import { FIELDS } from '../fields';

/* Edit E-com User */

export default function EditEcomScanUserPage({ params }) {
  const { id } = use(params);

  return (
    <FormView
      id={id}
      cfg={{
        title: "E-com Register",
        addTitle: "Edit E-com User",
        basePath: '/admin/staff-management/',
        slugPath: "ecom-register",
        endpoint: '/api/ecom-register',
        scope: ["business"],
        fields: FIELDS,
      }}
    />
  );
}


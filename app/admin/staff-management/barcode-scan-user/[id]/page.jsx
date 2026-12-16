'use client';
import { use } from 'react';
import FormView from '@/components/FormView';
import { FIELDS } from '../fields';

/* Edit Barcode Scan User */

export default function EditBarcodeScanUserPage({ params }) {
  const { id } = use(params);

  return (
    <FormView
      id={id}
      cfg={{
        title: "Barcode Scan User",
        addTitle: "Edit Barcode Scan User",
        basePath: '/admin/staff-management/',
        slugPath: "barcode-scan-user",
        endpoint: '/api/barcode-scan-user',
        scope: ["business"],
        fields: FIELDS,
      }}
    />
  );
}


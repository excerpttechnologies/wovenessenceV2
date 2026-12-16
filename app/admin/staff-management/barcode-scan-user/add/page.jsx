
'use client';
import FormView from '@/components/FormView';
import { FIELDS } from '../fields';

/* Add Barcode Scan User */

export default function AddBarcodeScanUserPage() {
  return (
    <FormView
      cfg={{
        title: "Barcode Scan User",
        addTitle: "Add Barcode Scan User",
        basePath: '/admin/staff-management/',
        slugPath: "barcode-scan-user",
        endpoint: '/api/barcode-scan-user',
        scope: ["business"],
        fields: FIELDS,
      }}
    />
  );
}

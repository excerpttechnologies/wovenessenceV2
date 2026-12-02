'use client';
import { use } from 'react';
import TabbedFormView from '@/components/TabbedFormView';
import { useScope } from '@/components/ScopeContext';
import {
  TABS, isCustomerLoyaltyFieldReadOnly, isCustomerB2BSectionVisible,
  onCustomerLoadDoc, onCustomerOptionChange,
} from '../tabs';

/* Edit Customers - four tabs, one Submit per tab. */

export default function EditCustomerPage({ params }) {
  const { id } = use(params);
  const { can } = useScope();
  const canEditLoyalty = can ? can('/admin/contact/customer', 'update') : true;

  return (
    <TabbedFormView
      id={id}
      cfg={{
        title: "Customers",
        addTitle: "Edit Customers",
        basePath: '/admin/contact/',
        slugPath: "customer",
        endpoint: '/api/customer',
        scope: ["business"],
        contactKind: "Customer",
        tabs: TABS,
        onOptionChange: onCustomerOptionChange,
        onLoadDoc: onCustomerLoadDoc,
        isSectionVisible: isCustomerB2BSectionVisible,
        emptyTabNote: 'Price Setup, Agent Setup, Credit Setup and Tax Other Setup are available for B2B Interstore customers.',
        isFieldReadOnly: (f) => isCustomerLoyaltyFieldReadOnly(f, canEditLoyalty),
      }}
    />
  );
}

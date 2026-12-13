'use client';
import { use } from 'react';
import StoreTradeDocument from '@/components/StoreTradeDocument';

/* Print Inter Store Sales Invoice. */

export default function StoreSalesInvoicePrintPage({ params }) {
  const { id } = use(params);
  return <StoreTradeDocument kind="invoice" id={id} />;
}

'use client';
import { use } from 'react';
import StoreTradeDocument from '@/components/StoreTradeDocument';

/* Print Inter Store Sales Invoice. */

export default function StoreSalesInvoicePrintPage({ params, searchParams }) {
  const { id } = use(params);
  const { document } = use(searchParams);
  return <StoreTradeDocument kind="invoice" id={id} statutoryPrint={document === 'statutory'} />;
}

'use client';
import { use } from 'react';
import StoreTradeDocument from '@/components/StoreTradeDocument';

/* Print Inter Store Delivery Challan - reached from the list's print icon. */

export default function StoreDeliveryChallanPrintPage({ params }) {
  const { id } = use(params);
  return <StoreTradeDocument kind="challan" id={id} printPreview />;
}

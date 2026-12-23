'use client';
import { useParams } from 'next/navigation';
import TransferChallanView from '@/components/TransferChallanView';

/* Delivery Challan for a stock transfer, printed in the same traditional
   theme as the Interstore Delivery Challan. */
export default function TransferChallanPage() {
  const { id } = useParams();
  return <TransferChallanView id={id} />;
}

'use client';
import StoreDeliveryChallanView from '@/components/StoreDeliveryChallanView';

/* Inter Store Delivery Challans - Pending and Completed render as two
   stacked tables on one page, the same layout /admin/transport/delivery
   uses for Goods Received. All of it lives in the view component. */

export default function StoreDeliveryChallanListPage() {
  return <StoreDeliveryChallanView />;
}

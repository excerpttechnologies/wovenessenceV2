'use client';
import IcChallanForm from '@/components/IcChallanForm';

export default function DeliveryChallanAddPage() {
  return (
    <IcChallanForm
      cfg={{
        title: 'Inter Company Delivery Challans',
        addTitle: 'Inter Company Delivery Challan',
        basePath: '/admin/transaction/intercompanysell/',
        slugPath: 'deliverychallan',
        endpoint: '/api/ic-delivery-challan',
        scope: ['business', 'location', 'finYear'],
        docType: 'Inter Company Delivery Challan',
        showInfo: true,
        billingGrid: true,
        manualDestination: true,
        afterSaveHref: (id) => '/admin/transaction/intercompanysell/deliverychallan/print/' + id,
      }}
    />
  );
}

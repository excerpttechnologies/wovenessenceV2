'use client';
import IcChallanForm from '@/components/IcChallanForm';

/* Add Inter Company Delivery Challan.
   DC No is issued by the server on save from the Doc Setup master, so it is
   not on this form - it appears readonly on the edit screen. */

export default function AddIcDeliveryChallanPage() {
  return (
    <IcChallanForm
      cfg={{
        title: 'Inter Company Delivery Challans',
        addTitle: 'Consignment Given',
        basePath: '/admin/transaction/intercompanysell/',
        slugPath: 'deliverychallan',
        endpoint: '/api/ic-delivery-challan',
        scope: ['business', 'location', 'finYear'],
        docType: 'Inter Company Delivery Challan',
        consignment: true,
        showInfo: false,
        showTotals: false,
        billingGrid: true,
        manualDestination: true,
        /* Submit lands on the print preview; Print is pressed there */
        afterSaveHref: (savedId) =>
          '/admin/transaction/intercompanysell/deliverychallan/print/' + savedId,
      }}
    />
  );
}

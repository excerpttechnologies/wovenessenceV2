import StoreTradeDocument from '@/components/StoreTradeDocument';

export default async function SalesInvoicePrintPage({ params }) {
  const { id } = await params;
  return <StoreTradeDocument kind="invoice" id={id} sales printPreview />;
}

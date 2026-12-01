import StockTransferPacketPrintView from '@/components/StockTransferPacketPrintView';

/* Print action from the Stock Transfers listing. The id is the selected row. */
export default async function StockTransferPacketPrintPage({ params }) {
  const { id } = await params;
  return <StockTransferPacketPrintView id={id} />;
}

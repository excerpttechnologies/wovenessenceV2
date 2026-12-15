import { after } from 'next/server';
import { isGstzenEnabled, processGstzenInvoice } from '@/lib/gstzen/service';

export function startGstzenAfterPosting(kind, id) {
  if (!isGstzenEnabled()) return;
  after(async () => {
    try {
      await processGstzenInvoice(kind, id);
    } catch {
      console.error('GSTZen background worker could not complete. The durable queue will recover the invoice.');
    }
  });
}

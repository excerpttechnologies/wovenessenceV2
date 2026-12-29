import { Suspense } from 'react';
import { forbidden } from 'next/navigation';
import { isValidObjectId } from 'mongoose';
import PosTillNew from '@/components/PosTillNew';
import PosEditAuthorizationPrompt from '@/components/PosEditAuthorizationPrompt';
import { requireSession } from '@/lib/session';
import { cashierMayOpenInvoiceEditor } from '@/lib/posEditAuthorization';

/* NEW POS TEMPLATE (29-12-2026): same as /admin/pos/add, renders the new layout.
   the browser tab reads POS rather than the app name - the till opens in a
   tab of its own from the POS list */
export const metadata = { title: 'POS' };

/* The till reads ?business=&location= with useSearchParams(), which needs a
   Suspense boundary, and it renders as a fixed overlay so the admin sidebar
   and top bar are not visible - matching the original. */

export default async function CreatePosPage({ searchParams }) {
  const { invoice } = await searchParams;
  const editId = Array.isArray(invoice) ? invoice[0] : invoice;
  if (editId) {
    const session = await requireSession();
    if (!session || !isValidObjectId(editId)) forbidden();
    if (!(await cashierMayOpenInvoiceEditor(session, editId))) {
      return <PosEditAuthorizationPrompt invoiceId={editId} />;
    }
  }
  return (
    <Suspense fallback={<div className="fixed inset-0 z-50 bg-white p-8 text-inkmuted">Loading POS...</div>}>
      <PosTillNew />
    </Suspense>
  );
}

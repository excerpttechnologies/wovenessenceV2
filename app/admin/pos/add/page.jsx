import { Suspense } from 'react';
import { forbidden } from 'next/navigation';
import { isValidObjectId } from 'mongoose';
import PosTill from '@/components/PosTill';
import PosEditAuthorizationPrompt from '@/components/PosEditAuthorizationPrompt';
import { requireSession } from '@/lib/session';
import { cashierMayOpenInvoiceEditor } from '@/lib/posEditAuthorization';

/* the browser tab reads POS rather than the app name - the till opens in a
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
      <PosTill />
    </Suspense>
  );
}

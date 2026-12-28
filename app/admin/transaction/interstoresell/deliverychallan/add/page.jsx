'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Icon from '@/components/Icon';
import StoreSellDocForm from '@/components/StoreSellDocForm';
import InterStoreReturnChallanForm from '@/components/InterStoreReturnChallanForm';
import { IS_DC_RETURN_SCREEN, isCashierRole } from '@/lib/roles';
import { useScope } from '@/components/ScopeContext';

function DeliveryChallanAddInner() {
  const searchParams = useSearchParams();
  const { perms, user, can } = useScope();
  const cashier = isCashierRole(user?.role);
  const initialMode = searchParams.get('mode') === 'return' ? 'return' : 'transfer';
  const [mode, setMode] = useState(initialMode);
  const showReturnOption = perms?.capabilities?.interStoreMenuMode === 'different_gstin' || initialMode === 'return';

  if (cashier) return <div className="space-y-3">
    {can(IS_DC_RETURN_SCREEN, 'create') && (
      <Link className="btn btn-outline" href={IS_DC_RETURN_SCREEN + '/add'}>Create Return Delivery Challan</Link>
    )}
    {initialMode !== 'return' && <StoreSellDocForm kind="challan" />}
  </div>;

  if (!showReturnOption) {
    return <StoreSellDocForm kind="challan" />;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-white px-4 py-2.5">
        <span className="text-xs font-semibold uppercase tracking-wide text-inkmuted">Challan Type:</span>
        <button
          type="button"
          className={'btn btn-sm ' + (mode === 'transfer' ? 'btn-primary' : 'btn-outline')}
          onClick={() => setMode('transfer')}
        >
          Standard Delivery Challan
        </button>
        <button
          type="button"
          className={'btn btn-sm ' + (mode === 'return' ? 'btn-primary' : 'btn-outline')}
          onClick={() => setMode('return')}
        >
          Return Delivery Challan (Defective / Purchase Return)
        </button>
        <span className="flex-1" />
        <Link className="btn btn-ghost btn-sm" href="/admin/transaction/interstoresell/deliverychallan">
          <Icon name="back" size={14} /> Back
        </Link>
      </div>

      {mode === 'return' ? (
        <div className="card">
          <div className="card-head">
            <span className="card-title">Return Delivery Challan to Warehouse</span>
          </div>
          <div className="card-body">
            <InterStoreReturnChallanForm />
          </div>
        </div>
      ) : (
        <StoreSellDocForm kind="challan" />
      )}
    </div>
  );
}

export default function DeliveryChallanAddPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-inkmuted">Loading form...</div>}>
      <DeliveryChallanAddInner />
    </Suspense>
  );
}

'use client';

import { use } from 'react';
import Link from 'next/link';
import Icon from '@/components/Icon';

export default function DcReturnEditPage({ params }) {
  const { id } = use(params);
  return (
    <div className="card">
      <div className="card-head">
        <span className="card-title">Edit Return Delivery Challan</span>
        <span className="flex-1" />
        <Link className="btn btn-ghost" href={`/admin/transaction/interstoresell/dcreturn/${id}`}>
          <Icon name="back" size={14} /> View RDC
        </Link>
      </div>
      <div className="card-body space-y-3 text-sm">
        <div className="flash flash-err">
          Dispatched Return Delivery Challans cannot be edited directly because physical return stock has already left the branch.
          If Warehouse has not yet accepted this RDC, you may cancel it from the RDC listing page to restore stock safely and create a new RDC.
        </div>
        <div className="flex gap-2">
          <Link className="btn btn-primary" href={`/admin/transaction/interstoresell/dcreturn/${id}`}>View / Print RDC</Link>
          <Link className="btn btn-outline" href="/admin/transaction/interstoresell/dcreturn">Back to List</Link>
        </div>
      </div>
    </div>
  );
}

'use client';
import { Suspense } from 'react';
import TransactionSummaryView from './TransactionSummaryView';

export default function TransactionSummaryReportPage() {
  return (
    <Suspense fallback={<div className="card"><div className="card-body dt-empty"><span className="spin" /></div></div>}>
      <TransactionSummaryView />
    </Suspense>
  );
}

// 'use client';
// import ReportView from '@/components/ReportView';
// import { REPORT } from './fields';

// /* Reports -> POS Summary Report */

// export default function PosSummaryReportPage() {
//   return <ReportView spec={REPORT} />;
// }








'use client';
import ReportView from '@/components/ReportView';
import { REPORT } from './fields';

/* Reports -> POS Summary Report */

/* ALIGNMENT (user, 08-12-2026): the shared `.dt th` rule forces every heading
   left, which beat the `text-right` ReportView puts on amount columns - so the
   headings sat left over right-aligned numbers. Scoped to this page only, so
   no other report changes. */
export default function PosSummaryReportPage() {
  return (
    <div className="pos-summary-report">
      <style>{`.pos-summary-report table.dt th.text-right { text-align: right; }`}</style>
      <ReportView spec={REPORT} />
    </div>
  );
}

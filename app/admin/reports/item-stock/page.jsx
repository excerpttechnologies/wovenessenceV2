'use client';
import ReportView from '@/components/ReportView';
import { REPORT } from './fields';
import { useScope } from '@/components/ScopeContext';

const hiddenColumns = new Set(['closeValue', 'rate', 'refNo', 'reason']);
const cashierReport = {
  ...REPORT,
  tiles: REPORT.tiles.filter(tile => !hiddenColumns.has(tile.k)),
  tabs: REPORT.tabs.map(tab => ({
    ...tab,
    sections: tab.sections.map(section => ({
      ...section, columns: section.columns.filter(column => !hiddenColumns.has(column.k)),
    })),
  })),
};

/* Reports -> Item Stock Report */

export default function ItemStockReportPage() {
  const { user } = useScope();
  return <ReportView spec={user?.role === 'Cashier' ? cashierReport : REPORT} />;
}

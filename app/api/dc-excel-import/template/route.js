import * as XLSX from 'xlsx';

/* /api/dc-excel-import/template - Download Excel template */

export async function GET() {
  const rows = [
    ['SL NO', 'BARCODE', 'QTY', 'ITEM'],
    [1, '11A2979', 1, '15-S-TSR'],
    [2, '11A2980', 2, 'CRB'],
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 10 },
    { wch: 20 },
    { wch: 10 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'DC Import');

  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  return new Response(buffer, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="dc-import-template.xlsx"',
    },
  });
}

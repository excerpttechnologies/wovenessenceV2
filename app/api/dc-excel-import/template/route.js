import ExcelJS from 'exceljs';

/* /api/dc-excel-import/template - Download Excel template */

export async function GET(req) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('DC Import');

  // Set columns - one ITEM column only; the value is the item code/name
  worksheet.columns = [
    { header: 'SL NO', key: 'slNo', width: 10 },
    { header: 'BARCODE', key: 'barcode', width: 20 },
    { header: 'QTY', key: 'qty', width: 10 },
    { header: 'ITEM', key: 'item', width: 20 },
  ];

  // Style header
  worksheet.getRow(1).eachCell((cell) => {
    cell.font = { bold: true };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE0E0E0' },
    };
  });

  // Add sample data
  worksheet.addRow({
    slNo: 1,
    barcode: '11A2979',
    qty: 1,
    item: '15-S-TSR',
  });

  worksheet.addRow({
    slNo: 2,
    barcode: '11A2980',
    qty: 2,
    item: 'CRB',
  });

  // Generate buffer
  const buffer = await workbook.xlsx.writeBuffer();

  return new Response(buffer, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="dc-import-template.xlsx"',
    },
  });
}

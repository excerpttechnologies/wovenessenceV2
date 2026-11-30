import ExcelJS from 'exceljs';

/* /api/dc-excel-import/template - Download Excel template */

export async function GET(req) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('DC Import');

  // Set columns
  worksheet.columns = [
    { header: 'SL NO', key: 'slNo', width: 10 },
    { header: 'BARCODE', key: 'barcode', width: 20 },
    { header: 'QTY', key: 'qty', width: 10 },
    { header: 'ITEM CODE', key: 'itemCode', width: 15 },
    { header: 'ITEM NAME', key: 'itemName', width: 30 },
    { header: 'UOM', key: 'uom', width: 10 },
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
    barcode: '11A2972',
    qty: 1,
    itemCode: 'ITEM001',
    itemName: 'Sample Item',
    uom: 'PCS',
  });

  worksheet.addRow({
    slNo: 2,
    barcode: '11A2999',
    qty: 5,
    itemCode: 'ITEM002',
    itemName: 'Another Item',
    uom: 'PCS',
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

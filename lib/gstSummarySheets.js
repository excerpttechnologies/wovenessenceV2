
/* GST Summary sheets for the SERVER (user, 24-12-2026)

   Used by the GST Report Email Schedule (lib/gstReportScheduler.js) to build
   the same Excel / JSON files as the GST Summary page's Download All buttons,
   without a browser. Everything down to ALL_SHEETS is COPIED UNCHANGED from
   the live component in app/admin/reports/gst-summary/GstSummaryView.jsx -
   when a column changes there, change it here too so the mailed file matches. */

function amount(value) {
  return Number(value || 0).toFixed(2);
}

function b2bDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
}

function b2bSezDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(d.getDate()).padStart(2, '0')}-${months[d.getMonth()]}-${String(d.getFullYear()).slice(-2)}`;
}

const B2B_SEZ_TITLE = 'Summary For B2B, SEZ, DE';

const B2B_SEZ_HEADERS = [
  'GSTIN/UIN of Recipient', 'Receiver Name', 'Invoice Number', 'Invoice date', 'Invoice Value',
  'Place Of Supply', 'Reverse Charge', 'Applicable % of Tax Rate', 'Invoice Type',
  'E-Commerce GSTIN', 'Rate', 'Taxable Value', 'Cess Amount',
];

const b2bSezCells = (row) => [
  row.gstin, row.receiverName, row.invoiceNo, b2bSezDate(row.invoiceDate), amount(row.invoiceValue),
  row.placeOfSupply, row.reverseCharge, row.applicablePct, row.invoiceType,
  row.ecommerceGstin, amount(row.rate), amount(row.taxableValue), row.cessAmount,
];

const B2BA_TITLE = 'Summary For B2BA';

const B2BA_HEADERS = [
  'GSTIN/UIN of Recipient', 'Receiver Name', 'Original Invoice Number', 'Original Invoice date',
  'Revised Invoice Number', 'Revised Invoice date', 'Invoice Value', 'Place Of Supply',
  'Reverse Charge', 'Applicable % of Tax Rate', 'Invoice Type', 'E-Commerce GSTIN',
  'Rate', 'Taxable Value', 'Cess Amount',
];

const B2BA_NUMERIC = [6, 9, 12, 13];

const b2baCells = (row) => [
  row.gstin, row.receiverName, row.originalInvoiceNo, b2bSezDate(row.originalInvoiceDate),
  row.revisedInvoiceNo, b2bSezDate(row.revisedInvoiceDate), amount(row.invoiceValue), row.placeOfSupply,
  row.reverseCharge, row.applicablePct, row.invoiceType, row.ecommerceGstin,
  amount(row.rate), amount(row.taxableValue), row.cessAmount,
];

const B2CLA_TITLE = 'Summary For B2CLA';

const B2CLA_HEADERS = [
  'Original Invoice Number', 'Original Invoice date', 'Original Place Of Supply',
  'Revised Invoice Number', 'Revised Invoice date', 'Invoice Value',
  'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN',
];

const B2CLA_NUMERIC = [5, 6, 7, 8];

const b2claCells = (row) => [
  row.originalInvoiceNo, b2bSezDate(row.originalInvoiceDate), row.originalPlaceOfSupply,
  row.revisedInvoiceNo, b2bSezDate(row.revisedInvoiceDate), amount(row.invoiceValue),
  row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount, row.ecommerceGstin,
];

const B2CSA_TITLE = 'Summary For B2CSA';

const B2CSA_HEADERS = [
  'Financial Year', 'Original Month', 'Place Of Supply', 'Type',
  'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN',
];

const B2CSA_NUMERIC = [5, 6];

const b2csaCells = (row) => [
  row.finYear, row.originalMonth, row.placeOfSupply, row.type,
  row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount, row.ecommerceGstin,
];

const CDNRA_TITLE = 'Summary For CDNRA';

const CDNRA_HEADERS = [
  'GSTIN/UIN of Recipient', 'Receiver Name', 'Original Note Number', 'Original Note Date',
  'Revised Note Number', 'Revised Note Date', 'Note Type', 'Place Of Supply', 'Reverse Charge',
  'Note Supply Type', 'Note Value', 'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount',
];

const CDNRA_NUMERIC = [10, 12, 13];

const cdnraCells = (row) => [
  row.gstin, row.receiverName, row.originalNoteNo, b2bSezDate(row.originalNoteDate),
  row.revisedNoteNo, b2bSezDate(row.revisedNoteDate), row.noteType, row.placeOfSupply, row.reverseCharge,
  row.noteSupplyType, amount(row.noteValue), row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount,
];

const HSN_B2B_TITLE = 'Summary For HSN - B2B';

const HSN_B2B_HEADERS = [
  'HSN', 'Description', 'UQC', 'Total Quantity', 'Total Value', 'Rate', 'Taxable Value',
  'Integrated Tax Amount', 'Central Tax Amount', 'State/UT Tax Amount', 'Cess Amount',
];

const HSN_B2B_NUMERIC = [3, 4, 5, 6, 7, 8, 9];

const hsnB2bCells = (row) => [
  row.hsn, row.description, row.uqc, amount(row.totalQuantity), amount(row.totalValue), amount(row.rate),
  amount(row.taxableValue), amount(row.integratedTax), amount(row.centralTax), amount(row.stateTax), row.cessAmount,
];

const HSN_B2C_TITLE = 'Summary For HSN - B2C';

const HSN_B2C_HEADERS = [
  'HSN', 'Description', 'UQC', 'Total Quantity', 'Total Value', 'Rate', 'Taxable Value',
  'Integrated Tax Amount', 'Central Tax Amount', 'State/UT Tax Amount', 'Cess Amount',
];

const HSN_B2C_NUMERIC = [3, 4, 5, 6, 7, 8, 9];

const hsnB2cCells = (row) => [
  row.hsn, row.description, row.uqc, amount(row.totalQuantity), amount(row.totalValue), amount(row.rate),
  amount(row.taxableValue), amount(row.integratedTax), amount(row.centralTax), amount(row.stateTax), row.cessAmount,
];

const CDNURA_TITLE = 'Summary For CDNURA';

const CDNURA_HEADERS = [
  'UR Type', 'Original Note Number', 'Original Note Date', 'Revised Note Number', 'Revised Note Date',
  'Note Type', 'Place Of Supply', 'Note Value', 'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount',
];

const CDNURA_NUMERIC = [7, 9, 10];

const cdnuraCells = (row) => [
  row.urType, row.originalNoteNo, b2bSezDate(row.originalNoteDate), row.revisedNoteNo, b2bSezDate(row.revisedNoteDate),
  row.noteType, row.placeOfSupply, amount(row.noteValue), row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount,
];

const ECO_TITLE = 'Summary For Supplies through ECO';

const ECO_HEADERS = [
  'Nature of Supply', 'GSTIN of E-Commerce Operator', 'E-Commerce Operator Name',
  'Net value of supplies', 'Integrated tax', 'Central tax', 'State/UT tax', 'Cess',
];

const ECO_NUMERIC = [3, 4, 5, 6, 7];

const ecoCells = (row) => [
  row.natureOfSupply, row.ecoGstin, row.ecoName,
  amount(row.netValue), amount(row.integratedTax), amount(row.centralTax), amount(row.stateTax), amount(row.cess),
];

const ECOA_TITLE = 'Summary For Amended Supplies through ECO';

const ECOA_HEADERS = [
  'Nature of Supply', 'Financial Year', 'Original Month/Quarter',
  'Original GSTIN of E-Commerce Operator', 'Revised GSTIN of E-Commerce Operator', 'E-Commerce Operator Name',
  'Revised Net value of supplies', 'Integrated tax', 'Central tax', 'State/UT tax', 'Cess',
];

const ECOA_NUMERIC = [6, 7, 8, 9, 10];

const ecoaCells = (row) => [
  row.natureOfSupply, row.finYear, row.originalMonth,
  row.originalGstin, row.revisedGstin, row.ecoName,
  amount(row.netValue), amount(row.integratedTax), amount(row.centralTax), amount(row.stateTax), amount(row.cess),
];

const ECOB2B_TITLE = 'Summary For Supplies U/s 9(5)-15-B2B';

const ECOB2B_HEADERS = [
  'Supplier GSTIN/UIN', 'Supplier Name', 'Recipient GSTIN/UIN', 'Recipient Name', 'Document Number', 'Document Date',
  'Value of supplies made', 'Place Of Supply', 'Document type', 'Rate', 'Taxable Value', 'Cess Amount',
];

const ECOB2B_NUMERIC = [6, 9, 10];

const ecob2bCells = (row) => [
  row.supplierGstin, row.supplierName, row.recipientGstin, row.recipientName, row.documentNo, b2bSezDate(row.documentDate),
  amount(row.value), row.placeOfSupply, row.documentType, amount(row.rate), amount(row.taxableValue), row.cessAmount,
];

const ECOURP2B_TITLE = 'Summary For Supplies U/s 9(5)-15-URP2B';

const ECOURP2B_HEADERS = [
  'Recipient GSTIN/UIN', 'Recipient Name', 'Document Number', 'Document Date', 'Value of supplies made',
  'Place Of Supply', 'Document type', 'Rate', 'Taxable Value', 'Cess Amount',
];

const ECOURP2B_NUMERIC = [4, 7, 8];

const ecourp2bCells = (row) => [
  row.recipientGstin, row.recipientName, row.documentNo, b2bSezDate(row.documentDate), amount(row.value),
  row.placeOfSupply, row.documentType, amount(row.rate), amount(row.taxableValue), row.cessAmount,
];

const ECOB2C_TITLE = 'Summary For Supplies U/s 9(5)-15-B2C';

const ECOB2C_HEADERS = ['Supplier GSTIN/UIN', 'Supplier Name', 'Place Of Supply', 'Taxable Value', 'Rate', 'Cess Amount'];

const ECOB2C_NUMERIC = [3, 4];

const ecob2cCells = (row) => [
  row.supplierGstin, row.supplierName, row.placeOfSupply, amount(row.taxableValue), amount(row.rate), row.cessAmount,
];

const ECOAB2B_TITLE = 'Summary For Supplies U/s 9(5) - 15A-B2B';

const ECOAB2B_HEADERS = [
  'Supplier GSTIN/UIN', 'Supplier Name', 'Recipient GSTIN/UIN', 'Recipient Name',
  'Original Document Number', 'Original Document Date', 'Revised Document Number', 'Revised Document Date',
  'Value of supplies made', 'Place Of Supply', 'Document type', 'Rate', 'Taxable Value', 'Cess Amount',
];

const ECOAB2B_NUMERIC = [8, 11, 12];

const ecoab2bCells = (row) => [
  row.supplierGstin, row.supplierName, row.recipientGstin, row.recipientName,
  row.originalDocumentNo, b2bSezDate(row.originalDocumentDate), row.revisedDocumentNo, b2bSezDate(row.revisedDocumentDate),
  amount(row.value), row.placeOfSupply, row.documentType, amount(row.rate), amount(row.taxableValue), row.cessAmount,
];

const ECOURP2C_TITLE = 'Summary For Supplies U/s 9(5)-15-URP2C';

const ECOURP2C_HEADERS = ['Place Of Supply', 'Taxable Value', 'Rate', 'Cess Amount'];

const ECOURP2C_NUMERIC = [1, 2];

const ecourp2cCells = (row) => [row.placeOfSupply, amount(row.taxableValue), amount(row.rate), row.cessAmount];

const ECOAB2C_TITLE = 'Summary For Supplies U/s 9(5)-15A-B2C';

const ECOAB2C_HEADERS = ['Financial Year', 'Original Month', 'Supplier GSTIN/UIN', 'Supplier Name',
  'Place Of Supply', 'Rate', 'Taxable Value', 'Cess Amount'];

const ECOAB2C_NUMERIC = [5, 6];

const ecoab2cCells = (row) => [row.finYear, row.originalMonth, row.supplierGstin, row.supplierName,
  row.placeOfSupply, amount(row.rate), amount(row.taxableValue), row.cessAmount];

const ECOAURP2B_TITLE = 'Summary For Supplies U/s 9(5)-15A-URP2B';

const ECOAURP2B_HEADERS = [
  'Recipient GSTIN/UIN', 'Recipient Name', 'Original Document Number', 'Original Document Date',
  'Revised Document Number', 'Revised Document Date', 'Value of supplies made', 'Document type',
  'Place Of Supply', 'Rate', 'Taxable Value', 'Cess Amount',
];

const ECOAURP2B_NUMERIC = [6, 9, 10];

const ecoaurp2bCells = (row) => [
  row.recipientGstin, row.recipientName, row.originalDocumentNo, b2bSezDate(row.originalDocumentDate),
  row.revisedDocumentNo, b2bSezDate(row.revisedDocumentDate), amount(row.value), row.documentType,
  row.placeOfSupply, amount(row.rate), amount(row.taxableValue), row.cessAmount,
];

const ECOAURP2C_TITLE = 'Summary For Supplies U/s 9(5)-15A-URP2C';

const ECOAURP2C_HEADERS = ['Financial Year', 'Original Month', 'Place Of Supply', 'Rate', 'Taxable Value', 'Cess Amount'];

const ECOAURP2C_NUMERIC = [3, 4];

const ecoaurp2cCells = (row) => [row.finYear, row.originalMonth, row.placeOfSupply,
  amount(row.rate), amount(row.taxableValue), row.cessAmount];

const B2CL_HEADERS = [
  'Invoice Number', 'Invoice date', 'Invoice Value', 'Place Of Supply',
  'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN',
];

const B2CL_NUMERIC = [2, 4, 5, 6];

const b2clCells = (row) => [
  row.invoiceNo, b2bDate(row.invoiceDate), amount(row.invoiceValue), row.placeOfSupply,
  row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount, row.ecommerceGstin,
];

const B2CS_HEADERS = [
  'Type', 'Place Of Supply', 'Applicable % of Tax Rate', 'Rate', 'Taxable Value',
  'Cess Amount', 'E-Commerce GSTIN',
];

const B2CS_NUMERIC = [3, 4];

const b2csCells = (row) => [
  row.type, row.placeOfSupply, row.applicablePct, amount(row.rate), amount(row.taxableValue),
  row.cessAmount, row.ecommerceGstin,
];

const CDNR_HEADERS = [
  'GSTIN/UIN of Recipient', 'Receiver Name', 'Note Number', 'Note Date', 'Note Type',
  'Place Of Supply', 'Reverse Charge', 'Note Supply Type', 'Note Value',
  'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount',
];

const CDNR_NUMERIC = [8, 10, 11];

const cdnrCells = (row) => [
  row.gstin, row.receiverName, row.noteNo, b2bDate(row.noteDate), row.noteType,
  row.placeOfSupply, row.reverseCharge, row.noteSupplyType, amount(row.noteValue),
  row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount,
];

const CDNUR_HEADERS = [
  'UR Type', 'Note Number', 'Note Date', 'Note Type', 'Place Of Supply', 'Note Value',
  'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount',
];

const CDNUR_NUMERIC = [5, 7, 8];

const cdnurCells = (row) => [
  row.urType, row.noteNo, b2bDate(row.noteDate), row.noteType, row.placeOfSupply,
  amount(row.noteValue), row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount,
];

const DOCS_HEADERS = ['Nature of Document', 'Sr. No. From', 'Sr. No. To', 'Total Number', 'Cancelled'];

export const ALL_SHEETS = [
  { sheet: 'docs', api: 'gst-summary-docs', title: 'Summary of documents issued during the tax period (13)',
    headers: DOCS_HEADERS, numeric: [3, 4],
    cells: (row) => [row.nature, row.fromNo, row.toNo, row.totalNumber, row.cancelled] },
  { sheet: 'b2b,sez,de', api: 'gst-summary-b2b', title: B2B_SEZ_TITLE, headers: B2B_SEZ_HEADERS, numeric: [4, 7, 10, 11], cells: b2bSezCells },
  { sheet: 'b2ba', api: 'gst-summary-b2ba', title: B2BA_TITLE, headers: B2BA_HEADERS, numeric: B2BA_NUMERIC, cells: b2baCells },
  { sheet: 'b2cl', api: 'gst-summary-b2cl', title: 'Summary For B2CL(5)', headers: B2CL_HEADERS, numeric: B2CL_NUMERIC, cells: b2clCells },
  { sheet: 'b2cla', api: 'gst-summary-b2cla', title: B2CLA_TITLE, headers: B2CLA_HEADERS, numeric: B2CLA_NUMERIC, cells: b2claCells },
  { sheet: 'b2cs', api: 'gst-summary-b2cs', title: 'Summary For B2CS(7)', headers: B2CS_HEADERS, numeric: B2CS_NUMERIC, cells: b2csCells },
  { sheet: 'b2csa', api: 'gst-summary-b2csa', title: B2CSA_TITLE, headers: B2CSA_HEADERS, numeric: B2CSA_NUMERIC, cells: b2csaCells },
  { sheet: 'cdnr', api: 'gst-summary-cdnr', title: 'Summary For CDNR(9B)', headers: CDNR_HEADERS, numeric: CDNR_NUMERIC, cells: cdnrCells },
  { sheet: 'cdnra', api: 'gst-summary-cdnra', title: CDNRA_TITLE, headers: CDNRA_HEADERS, numeric: CDNRA_NUMERIC, cells: cdnraCells },
  { sheet: 'cdnur', api: 'gst-summary-cdnur', title: 'Summary For CDNUR(9B)', headers: CDNUR_HEADERS, numeric: CDNUR_NUMERIC, cells: cdnurCells },
  { sheet: 'cdnura', api: 'gst-summary-cdnura', title: CDNURA_TITLE, headers: CDNURA_HEADERS, numeric: CDNURA_NUMERIC, cells: cdnuraCells },
  { sheet: 'hsn(b2b)', api: 'gst-summary-hsn-b2b', title: HSN_B2B_TITLE, headers: HSN_B2B_HEADERS, numeric: HSN_B2B_NUMERIC, cells: hsnB2bCells },
  { sheet: 'hsn(b2c)', api: 'gst-summary-hsn-b2c', title: HSN_B2C_TITLE, headers: HSN_B2C_HEADERS, numeric: HSN_B2C_NUMERIC, cells: hsnB2cCells },
  { sheet: 'eco', api: 'gst-summary-eco', title: ECO_TITLE, headers: ECO_HEADERS, numeric: ECO_NUMERIC, cells: ecoCells },
  { sheet: 'ecoa', api: 'gst-summary-ecoa', title: ECOA_TITLE, headers: ECOA_HEADERS, numeric: ECOA_NUMERIC, cells: ecoaCells },
  { sheet: 'ecob2b', api: 'gst-summary-ecob2b', title: ECOB2B_TITLE, headers: ECOB2B_HEADERS, numeric: ECOB2B_NUMERIC, cells: ecob2bCells },
  { sheet: 'ecourp2b', api: 'gst-summary-ecourp2b', title: ECOURP2B_TITLE, headers: ECOURP2B_HEADERS, numeric: ECOURP2B_NUMERIC, cells: ecourp2bCells },
  { sheet: 'ecob2c', api: 'gst-summary-ecob2c', title: ECOB2C_TITLE, headers: ECOB2C_HEADERS, numeric: ECOB2C_NUMERIC, cells: ecob2cCells },
  { sheet: 'ecoab2b', api: 'gst-summary-ecoab2b', title: ECOAB2B_TITLE, headers: ECOAB2B_HEADERS, numeric: ECOAB2B_NUMERIC, cells: ecoab2bCells },
  { sheet: 'ecourp2c', api: 'gst-summary-ecourp2c', title: ECOURP2C_TITLE, headers: ECOURP2C_HEADERS, numeric: ECOURP2C_NUMERIC, cells: ecourp2cCells },
  { sheet: 'ecoab2c', api: 'gst-summary-ecoab2c', title: ECOAB2C_TITLE, headers: ECOAB2C_HEADERS, numeric: ECOAB2C_NUMERIC, cells: ecoab2cCells },
  { sheet: 'ecoaurp2b', api: 'gst-summary-ecoaurp2b', title: ECOAURP2B_TITLE, headers: ECOAURP2B_HEADERS, numeric: ECOAURP2B_NUMERIC, cells: ecoaurp2bCells },
  { sheet: 'ecoaurp2c', api: 'gst-summary-ecoaurp2c', title: ECOAURP2C_TITLE, headers: ECOAURP2C_HEADERS, numeric: ECOAURP2C_NUMERIC, cells: ecoaurp2cCells },
];


/* the cells with numeric columns as real numbers (same rule as the page) */
export function typedCells(entry, row) {
  return entry.cells(row).map((value, index) => {
    const isNumber = entry.numeric.includes(index) && value !== '' && value !== null && value !== undefined
      && Number.isFinite(Number(value));
    return isNumber ? Number(value) : (value ?? '');
  });
}

/* results: [{ entry, rows, error }] - same shape as the page's fetchAllReports() */
export async function buildAllExcel(results, fromDate, toDate) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  results.forEach(({ entry, rows, error: sheetError }) => {
    const data = rows.map((row) => typedCells(entry, row));
    const aoa = [[entry.title], entry.headers, ...data];
    if (sheetError) aoa.push([`Error: ${sheetError}`]);
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = entry.headers.map((header) => ({ wch: Math.max(12, String(header).length + 2) }));
    XLSX.utils.book_append_sheet(wb, ws, entry.sheet);
  });
  return {
    filename: `GST-Summary-All_${fromDate}_to_${toDate}.xlsx`,
    content: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }),
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  };
}

export function buildAllJson(results, fromDate, toDate) {
  const reports = {};
  results.forEach(({ entry, rows, error: reportError }) => {
    const rowsOut = rows.map((row) => {
      const cells = typedCells(entry, row);
      return Object.fromEntries(entry.headers.map((header, index) => [header, cells[index] ?? '']));
    });
    reports[entry.sheet] = {
      report: entry.title,
      count: rowsOut.length,
      ...(reportError ? { error: reportError } : {}),
      rows: rowsOut,
    };
  });
  const payload = { fromDate, toDate, generatedAt: new Date().toISOString(), reportCount: results.length, reports };
  return {
    filename: `GST-Summary-All_${fromDate}_to_${toDate}.json`,
    content: Buffer.from(JSON.stringify(payload, null, 2)),
    contentType: 'application/json',
  };
}

/* Stock Transfer Packet - printed document layout.

   This module is deliberately pure. The exact same body and CSS are used by:
     - the in-app print view (components/StockTransferPacketPrintView.jsx)
     - the standalone HTML print route (/api/stock-transfer/<id>/packet-document)
     - the PDF download route (/api/stock-transfer/<id>/packet-download)

   The payload is built by lib/stockTransferPacketPrintData.js from the
   selected StockTransfer id. Nothing here reads global state or a "latest"
   document: the id chosen in the listing is the only source. */

const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();

export const esc = (value) => clean(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const dash = (value) => esc(value) || '-';

export function stpFormatDate(value) {
  if (!value) return '-';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return clean(value);
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
}

const stpNumber = (value, decimals = 2) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return '-';
  return n.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
};

const stpQty = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n) || n === 0) return '-';
  return n.toLocaleString('en-IN', { maximumFractionDigits: 3 });
};

export const STOCK_TRANSFER_PACKET_PRINT_CSS = `
  .stp-print-doc {
    --stp-ink: #000;
    --stp-rule: #000;
    box-sizing: border-box;
    width: 100%;
    max-width: 210mm;
    margin: 0 auto;
    padding: 10mm 10mm 12mm;
    background: #fff;
    color: var(--stp-ink);
    font-family: Arial, Helvetica, "Segoe UI", sans-serif;
    font-size: 10px;
    line-height: 1.35;
    /* app/globals.css uppercases the ERP data-entry screens; a saved document
       must be printed exactly as it was saved. */
    text-transform: none;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .stp-print-doc * { box-sizing: border-box; }
  .stp-title {
    margin: 0 0 4mm;
    text-align: center;
    font-size: 17px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .stp-meta {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 4mm;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .stp-meta th, .stp-meta td {
    border: 0.5pt solid var(--stp-rule);
    padding: 1.6mm 2mm;
    font-size: 10px;
    text-align: left;
    vertical-align: top;
  }
  .stp-meta th { width: 25mm; font-weight: 700; }
  .stp-meta td { font-weight: 600; }
  .stp-parties {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 5mm;
    margin-bottom: 5mm;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .stp-party { border: 0.5pt solid var(--stp-rule); min-width: 0; }
  .stp-party h2 {
    margin: 0;
    padding: 1.8mm 2mm;
    border-bottom: 0.5pt solid var(--stp-rule);
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    background: transparent;
  }
  .stp-party dl { margin: 0; padding: 1.5mm 2mm 2mm; }
  .stp-party dl > div {
    display: grid;
    grid-template-columns: 25mm minmax(0, 1fr);
    gap: 1.5mm;
    margin-bottom: 0.8mm;
  }
  .stp-party dt { font-weight: 700; }
  .stp-party dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
  .stp-items {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    margin-bottom: 4mm;
  }
  .stp-items th, .stp-items td {
    border: 0.5pt solid var(--stp-rule);
    padding: 1.4mm 1.2mm;
    font-size: 9px;
    vertical-align: top;
    overflow-wrap: anywhere;
  }
  .stp-items thead th {
    font-weight: 700;
    text-align: center;
    text-transform: uppercase;
  }
  .stp-items tbody tr { break-inside: avoid; page-break-inside: avoid; }
  .stp-items tfoot td { font-weight: 700; border-top: 0.8pt solid var(--stp-rule); }
  .stp-c { text-align: center; }
  .stp-r { text-align: right; }
  .stp-item-name { text-align: left; }
  .stp-total {
    display: flex;
    justify-content: flex-end;
    gap: 3mm;
    margin: 0 0 5mm;
    font-size: 10px;
    font-weight: 700;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .stp-total span {
    border: 0.5pt solid var(--stp-rule);
    padding: 1.4mm 3mm;
    min-width: 40mm;
  }
  .stp-signatures {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8mm;
    margin-top: 8mm;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .stp-sign {
    text-align: center;
    font-size: 10px;
    line-height: 1.5;
  }
  .stp-sign-label { font-weight: 700; }
  .stp-sign-space { height: 13mm; }
  .stp-sign-name { font-weight: 600; }

  /* ---------------------------------------------------------------- print */
  @media print {
    @page { size: A4 portrait; margin: 10mm 10mm 12mm; }
    html, body {
      width: auto;
      min-width: 0;
      margin: 0;
      padding: 0;
      background: #fff !important;
      color: #000 !important;
    }
    .stp-print-doc {
      width: 100% !important;
      max-width: none !important;
      margin: 0 !important;
      padding: 0 !important;
      font-size: 9.5px;
    }
    .no-print { display: none !important; }
    .stp-items thead { display: table-header-group; }
    .stp-meta, .stp-parties, .stp-total, .stp-signatures { break-inside: avoid; page-break-inside: avoid; }
  }
`;

function party(label, partyData) {
  const rows = [
    ['Business Name', partyData.businessName],
    ['Location', partyData.locationName],
    ['Address', partyData.address],
    ['City', partyData.city],
    ['State', partyData.state],
    ['PIN Code', partyData.pinCode],
    ['GSTIN', partyData.gstin],
  ];
  return `
    <section class="stp-party">
      <h2>${esc(label)}</h2>
      <dl>
        ${rows.map(([key, value]) => `<div><dt>${esc(key)}</dt><dd>${dash(value)}</dd></div>`).join('')}
      </dl>
    </section>`;
}

function itemRow(line) {
  return `
    <tr>
      <td class="stp-c">${esc(line.sn)}</td>
      <td class="stp-c">${dash(line.barcodeNo)}</td>
      <td class="stp-item-name">${dash(line.itemName)}</td>
      <td class="stp-c">${dash(line.hsn)}</td>
      <td class="stp-c">${line.gst === '' || line.gst === null || line.gst === undefined ? '-' : esc(stpNumber(line.gst, 0) + '%')}</td>
      <td class="stp-c">${dash(line.uom)}</td>
      <td class="stp-r">${stpQty(line.qty)}</td>
      <td class="stp-r">${line.rsp === null || line.rsp === undefined || line.rsp === '' ? '-' : esc(stpNumber(line.rsp))}</td>
    </tr>`;
}

/* One body for every print surface - on-screen view, standalone print HTML
   and the downloaded PDF all call this function. */
export function renderStockTransferPacketPrintBody(payload) {
  const lines = Array.isArray(payload?.lines) ? payload.lines : [];
  return `
    <div class="stp-print-doc">
      <h1 class="stp-title">Stock Transfer Packet</h1>

      <table class="stp-meta">
        <tbody>
          <tr>
            <th>Packet No</th><td>${dash(payload?.packetNo)}</td>
            <th>Packet Date</th><td>${esc(stpFormatDate(payload?.packetDate))}</td>
          </tr>
          <tr>
            <th>Packet Note</th><td colspan="3">${dash(payload?.packetNote)}</td>
          </tr>
        </tbody>
      </table>

      <div class="stp-parties">
        ${party('Transfer From', payload?.from || {})}
        ${party('Transfer To', payload?.to || {})}
      </div>

      <table class="stp-items">
        <colgroup>
          <col style="width:6%"><col style="width:13%"><col style="width:29%"><col style="width:10%">
          <col style="width:8%"><col style="width:9%"><col style="width:12%"><col style="width:13%">
        </colgroup>
        <thead>
          <tr>
            <th>Sl. No</th><th>Barcode</th><th>Item Name</th><th>HSN</th>
            <th>GST%</th><th>UoM</th><th>Qty</th><th>RSP</th>
          </tr>
        </thead>
        <tbody>
          ${lines.length ? lines.map(itemRow).join('') : '<tr><td colspan="8" class="stp-c">No items on this transfer.</td></tr>'}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="6" class="stp-r">Total Quantity</td>
            <td class="stp-r">${stpQty(payload?.totalQty)}</td>
            <td></td>
          </tr>
        </tfoot>
      </table>

      <div class="stp-total"><span>Total Qty: ${stpQty(payload?.totalQty)}</span></div>

      <div class="stp-signatures">
        <div class="stp-sign">
          <div class="stp-sign-label">Prepared By</div>
          <div class="stp-sign-space"></div>
          <div class="stp-sign-name">${dash(payload?.preparedBy)}</div>
        </div>
        <div class="stp-sign">
          <div class="stp-sign-label">Checked By</div>
          <div class="stp-sign-space"></div>
          <div class="stp-sign-name">&nbsp;</div>
        </div>
        <div class="stp-sign">
          <div class="stp-sign-label">${dash(payload?.sourceLocationName || 'Source Location / Warehouse')}</div>
          <div class="stp-sign-space"></div>
          <div class="stp-sign-name">Authorised Signatory</div>
        </div>
      </div>
    </div>`;
}

/* Standalone document: opens in a tab, can be printed with Ctrl+P, and is
   the exact HTML that the download route converts to PDF. */
export function buildStockTransferPacketPrintHtml(payload, { title = 'Stock Transfer Packet', orientation = 'portrait' } = {}) {
  const safeOrientation = orientation === 'landscape' ? 'landscape' : 'portrait';
  const maxWidth = safeOrientation === 'landscape' ? '297mm' : '210mm';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <style>
    html, body { margin: 0; padding: 0; background: #fff; color: #000; }
    ${STOCK_TRANSFER_PACKET_PRINT_CSS}
    .stp-print-doc { max-width: ${maxWidth}; }
    @media print { @page { size: A4 ${safeOrientation}; } }
    .stp-toolbar { max-width: ${maxWidth}; margin: 0 auto; padding: 10px; display: flex; gap: 8px; justify-content: flex-end; }
    .stp-toolbar button { padding: 7px 14px; border: 1px solid #999; background: #fff; color: #000; cursor: pointer; }
  </style>
</head>
<body>
  <div class="stp-toolbar no-print"><button type="button" onclick="window.print()">Print</button></div>
  ${renderStockTransferPacketPrintBody(payload)}
</body>
</html>`;
}

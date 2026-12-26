import { summarise } from '@/lib/challan';
import styles from './StoreChallanPrintSheet.module.css';

/* Stock Transfer Delivery Challan - the traditional printed sheet.

   It deliberately renders the same markup and imports the same stylesheet as
   the Interstore Delivery Challan (components/StoreChallanPrintSheet), so the
   two documents share one typography, border and spacing theme. The stock
   transfer payload has a different shape (dispatch/receive sides, no buyer),
   so this file maps it onto that theme instead of changing the Interstore
   component itself. */

const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const cleanPart = (value) => {
  const text = clean(value);
  return text === '-' ? '' : text.replace(/[,\s]+$/, '');
};
const formatQty = new Intl.NumberFormat('en-IN', { useGrouping: false, maximumFractionDigits: 3 });
const widths = [5.5, 13.5, 8, 8, 13, 34, 18];
const landscapeWidths = [4, 12, 6, 6, 9, 39, 24];

const docDate = (date) => {
  if (!date) return '';
  const parsed = new Date(date);
  return Number.isFinite(parsed.getTime())
    ? parsed.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' })
    : '';
};

const sideName = (party) => {
  const location = clean(party?.locationName);
  if (location && location !== '-') return location;
  const business = clean(party?.businessName);
  return business && business !== '-' ? business : '';
};

const addressParts = (party) => {
  const street = [party?.addressLine1, party?.addressLine2, party?.city]
    .map(cleanPart).filter(Boolean).join(', ');
  const saved = clean(party?.address);
  return {
    street: street || (saved && saved !== '-' ? saved : ''),
    state: cleanPart(party?.state),
    pin: cleanPart(party?.pinCode),
    phone: clean(party?.phone),
    gstin: cleanPart(party?.gstin),
  };
};

const displayUom = (line) => {
  const raw = clean(line?.uom);
  const type = clean(line?.uomType).toUpperCase();
  if (type === 'PC' || /^pc(?:s|\(s\))?$/i.test(raw)) return 'PC';
  if (type === 'MTR' || /^mtr/i.test(raw)) return 'MTR';
  return raw || type;
};

const descriptionOf = (line) => {
  const text = clean(line?.description) || clean(line?.itemName);
  return text === '-' ? '' : text;
};

export default function StockTransferChallanSheet({ doc, preview = false, orientation = 'portrait' }) {
  const isLandscape = orientation === 'landscape';
  const colWidths = isLandscape ? landscapeWidths : widths;
  const lines = Array.isArray(doc?.lines) ? doc.lines : [];
  const totals = summarise(lines);
  const quantities = [
    totals.totalPc ? 'Total Qty (PC): ' + formatQty.format(totals.totalPc) : '',
    totals.totalMtr ? 'Total Qty (MTR): ' + formatQty.format(totals.totalMtr) : '',
  ].filter(Boolean);
  const letterhead = sideName(doc?.from);
  const receiverName = sideName(doc?.to);
  const source = addressParts(doc?.from);
  const destination = addressParts(doc?.to);
  const senderMeta = [
    [source.state, source.pin].filter(Boolean).join(' - '),
    source.phone && 'Tel: ' + source.phone,
  ].filter(Boolean).join(', ');
  const receiverMeta = [
    [destination.state, destination.pin].filter(Boolean).join(' - '),
    destination.phone && 'Tel: ' + destination.phone,
    destination.gstin && 'GSTIN: ' + destination.gstin,
  ].filter(Boolean).join(', ');
  const referenceNo = clean(doc?.referenceNo) === '-' ? '' : clean(doc?.referenceNo);

  return <article className={styles.document + (preview ? ' ' + styles.preview : '') + (isLandscape ? ' ' + styles.landscape : '')}>
    <h1 className={styles.title}>Delivery Challan</h1>
    <div className={styles.frame}>
      <div className={styles.letterhead}>
        <div className={styles.companyLine}>
          <strong>{letterhead}</strong>
        </div>
        {source.street && <div>{source.street}</div>}
        {senderMeta && <div>{senderMeta}</div>}
        {source.gstin && <div><strong>GSTIN: {source.gstin}</strong></div>}
      </div>
      <div className={styles.parties}>
        <div>
          <strong>{receiverName}</strong>
          {destination.street && <div>{destination.street}</div>}
          {receiverMeta && <div>{receiverMeta}</div>}
        </div>
        <div className={styles.reference}>
          <div>DC Code. <strong>{doc?.transferNo}</strong></div>
          <div>Date : {docDate(doc?.transferDate)}</div>
          <div>Reference No. : {referenceNo}</div>
        </div>
      </div>
      <div className={styles.tableInset}>
        <table className={styles.items} aria-label="Printable Delivery Challan items">
          <colgroup>{colWidths.map((width, index) => <col key={index} style={{ width: width + '%' }} />)}</colgroup>
          <thead><tr>
            <th scope="col">Sl<br />No.</th>
            <th scope="col">Barcode</th><th scope="col">Qty</th><th scope="col">UOM</th>
            <th scope="col">HSN</th><th scope="col">Item Name / Description</th>
            <th scope="col">Remarks</th>
          </tr></thead>
          <tbody>{lines.map((line, index) => (
            <tr key={line.lineId || index}>
              <td>{index + 1}.</td>
              <td>{line.barcodeNo}</td>
              <td>{formatQty.format(Number(line.qty) || 0)}</td>
              <td>{displayUom(line)}</td>
              <td>{clean(line.hsn) === '-' ? '' : clean(line.hsn)}</td>
              <td>{descriptionOf(line)}</td>
              <td className={styles.narration}>{line.remarks || ''}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <div className={styles.totals}>
        {quantities.length
          ? quantities.join(' | ')
          : 'Total Qty: ' + formatQty.format(totals.totalQty)}
      </div>
    </div>
    {letterhead && <div className={styles.signature}>For {letterhead}</div>}
  </article>;
}

import { quantityByUom } from '@/lib/storeInvoiceDisplay';
import { returnReasonLabel, savedReturnReason } from '@/lib/purchaseReturnReasons';
import styles from './StoreChallanPrintSheet.module.css';

const companyName = (business) => business?.businessPrintName || business?.name || '';
const formatQty = new Intl.NumberFormat('en-IN', { useGrouping: false, maximumFractionDigits: 2 });
const displayUom = (uom) => /^pc(?:s|\(s\))?$/i.test(uom || '') ? 'Pc(s)' : uom;
const docDate = (date) => date ? new Date(date).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' }) : '';
const widths = [5.5, 13.5, 8, 8, 13, 34, 18];
const landscapeWidths = [4, 12, 6, 6, 9, 39, 24];
const returnWidths = [5.5, 13.5, 8, 8, 11, 23, 15, 15.5];
const landscapeReturnWidths = [4, 11, 5.5, 5.5, 8, 28, 18, 20];

function addressParts(location, business) {
  const place = location || business;
  const street = [place?.addressLine1, place?.addressLine2, place?.city].filter(Boolean).join(', ');
  const fallback = [business?.addressLine1, business?.addressLine2, business?.city].filter(Boolean).join(', ');
  return {
    street: street || fallback,
    state: place?.state || business?.state,
    pin: place?.zipCode || business?.zipCode,
    phone: place?.mobile || place?.alternateContactNumber || business?.mobile || business?.alternateContactNumber,
    gstin: place?.gstin || business?.gstin,
  };
}

export default function StoreChallanPrintSheet({ doc, parties, preview = false, orientation = 'portrait' }) {
  const isLandscape = orientation === 'landscape';
  const items = doc.items || [];
  const isReturn = doc.dcType === 'return';
  const seller = companyName(parties.seller) || parties.source?.name || '';
  const sourceLocation = parties.source?.name;
  /* The letterhead names the DISPATCH location, not the registered business:
     JNR and Warehouse can share one GSTIN but are different dispatch points,
     and the challan must say which store the goods left from. */
  const letterhead = sourceLocation || seller;
  const source = addressParts(parties.source, parties.seller);
  const destination = addressParts(parties.destination, parties.buyer);
  const destinationName = parties.destination?.name || doc.toLocationName || companyName(parties.buyer);
  const quantities = quantityByUom(items.map(line => ({ ...line, uom: displayUom(line.uom) })));
  const colWidths = isReturn
    ? (isLandscape ? landscapeReturnWidths : returnWidths)
    : (isLandscape ? landscapeWidths : widths);

  return <article className={styles.document + (preview ? ' ' + styles.preview : '') + (isLandscape ? ' ' + styles.landscape : '')}>
    <h1 className={styles.title}>{isReturn ? 'Return Delivery Challan' : 'Delivery Challan'}</h1>
    <div className={styles.frame}>
      <div className={styles.letterhead}>
        <div className={styles.companyLine}>
          <strong>{letterhead}</strong>
          {isReturn && seller && seller !== letterhead && <div>{seller}</div>}
        </div>
        {source.street && <div>{source.street}</div>}
        {(source.state || source.pin || source.phone) && (
          <div>{[[source.state, source.pin].filter(Boolean).join(' - '), source.phone && 'Tel: ' + source.phone].filter(Boolean).join(', ')}</div>
        )}
        {source.gstin && <div><strong>GSTIN: {source.gstin}</strong></div>}
      </div>
      <div className={styles.parties}>
        <div>
          <strong>{destinationName}</strong>
          {isReturn && companyName(parties.buyer) && companyName(parties.buyer) !== destinationName && <div>{companyName(parties.buyer)}</div>}
          {(destination.street || doc.customerAddress) && <div>{destination.street || doc.customerAddress}</div>}
          <div>{[
            destination.pin && 'PIN - ' + destination.pin,
            destination.phone && 'Tel: ' + destination.phone,
            (doc.customerGstn || destination.gstin) && 'GSTIN: ' + (doc.customerGstn || destination.gstin),
          ].filter(Boolean).join(', ')}</div>
        </div>
        <div className={styles.reference}>
          <div>{isReturn ? 'RDC No.' : 'DC Code.'} <strong>{doc.dcNo}</strong></div>
          <div>Date : {docDate(doc.dcDate)}</div>
          <div>
            {isReturn ? 'Original DC No. : ' : 'Reference No. : '}
            {isReturn
              ? (Array.isArray(doc.originalDcNos) && doc.originalDcNos.length
                ? doc.originalDcNos.join(', ')
                : (doc.referenceNo || doc.refNo || [...new Set(items.map((l) => l.originalDcNo).filter(Boolean))].join(', ')))
              : (doc.referenceNo || doc.refNo || '')}
          </div>
        </div>
      </div>
      <div className={styles.tableInset}>
        <table className={styles.items} aria-label="Printable Delivery Challan items">
          <colgroup>{colWidths.map((width, index) => <col key={index} style={{ width: width + '%' }} />)}</colgroup>
          <thead><tr>
            <th scope="col">Sl<br />No.</th>
            <th scope="col">Barcode</th><th scope="col">Qty</th><th scope="col">UOM</th>
            <th scope="col">HSN</th><th scope="col">Item Name / Description</th>
            {isReturn && <th scope="col">Reason for Return</th>}
            <th scope="col">Remarks</th>
          </tr></thead>
          <tbody>{items.map((line, index) => (
            <tr key={line.lineId || index}>
              <td>{index + 1}.</td><td>{line.barcodeNo}</td><td>{formatQty.format(line.qty)}</td>
              <td>{displayUom(line.uom)}</td><td>{line.hsn || line.hsnCode}</td>
              <td>{line.printDescription || line.itemName || line.itemCode}</td>
              {isReturn && <td>{returnReasonLabel(savedReturnReason(line, doc.returnReason))}</td>}
              <td className={styles.narration}>{line.remarks || ''}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <div className={styles.totals}>
        {quantities.map(({ uom, qty }) => (
          <div key={uom}>Total Qty{uom ? ' (' + displayUom(uom) + ')' : ''} : {formatQty.format(qty)}</div>
        ))}
        {isReturn && (doc.narration || doc.remarks) && (
          <div style={{ fontWeight: 400, marginTop: '4pt' }}><strong>Narration :</strong> {doc.narration || doc.remarks}</div>
        )}
      </div>
    </div>
    {/* same dispatch location as the letterhead - "For TEMPLE FABRICS
        WAREHOUSE", not the registered business name */}
    {letterhead && <div className={styles.signature}>For {letterhead}{isReturn && <div>Authorized Signatory</div>}</div>}
  </article>;
}

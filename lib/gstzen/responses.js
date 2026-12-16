import { verify } from 'node:crypto';
import { GstzenError, providerRejection } from './client.js';
import { gstDate } from './buildINV01.js';

export function parseSigned(value) {
  try {
    const parts = value.split('.');
    if (parts.length !== 3 || !parts[2]) return null;
    const body = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return { issuer: body.iss, data: JSON.parse(body.data) };
  } catch {
    return null;
  }
}

export function signedInvoiceData(invoice) {
  const { einvoice, invoiceNo } = invoice;
  if (einvoice?.status !== 'GENERATED' || !einvoice.irn) return null;
  const signed = parseSigned(einvoice.signedInvoice)?.data;
  return signed?.Irn === einvoice.irn && signed.DocDtls?.No === (invoiceNo || invoice.salesInvoiceNo)
    && Array.isArray(signed.ItemList) && signed.ItemList.length && signed.ValDtls ? signed : null;
}

export function signedInvoicePrintData(invoice) {
  const signed = signedInvoiceData(invoice);
  if (!signed) return null;
  const money = value => value == null || value === '' ? NaN : Number(value);
  const items = signed.ItemList.map(line => ({
    lineId: String(line.SlNo),
    serialNumber: line.SlNo,
    itemName: line.PrdDesc,
    hsn: line.HsnCd,
    uom: line.Unit,
    qty: money(line.Qty),
    unitRate: money(line.UnitPrice),
    gstPct: money(line.GstRt),
    beforeTax: money(line.AssAmt),
    grossAmount: money(line.TotAmt),
    igst: money(line.IgstAmt ?? 0),
    cgst: money(line.CgstAmt ?? 0),
    sgst: money(line.SgstAmt ?? 0),
    netAmount: money(line.TotItemVal),
  }));
  const amounts = {
    taxableValue: money(signed.ValDtls.AssVal),
    igstTotal: money(signed.ValDtls.IgstVal ?? 0),
    cgstTotal: money(signed.ValDtls.CgstVal ?? 0),
    sgstTotal: money(signed.ValDtls.SgstVal ?? 0),
    roundOff: money(signed.ValDtls.RndOffAmt ?? 0),
    netValue: money(signed.ValDtls.TotInvVal),
  };
  const fields = ['qty', 'unitRate', 'gstPct', 'beforeTax', 'grossAmount', 'igst', 'cgst', 'sgst', 'netAmount'];
  return Object.values(amounts).every(Number.isFinite) && items.every(line => fields.every(field => Number.isFinite(line[field])))
    ? { items, ...amounts } : null;
}

export function readInvoiceResponse(result, payload, environment) {
  if (result.IrnStatus !== 'GEN' || !/^[a-f0-9]{64}$/i.test(result.Irn || '')) throw providerRejection(result);
  const signed = parseSigned(result.SignedQRCode);
  const signedInvoice = parseSigned(result.SignedInvoice);
  const document = signed?.data;
  const ackDate = gstDate(result.AckDt);
  if (!document || !signedInvoice || !ackDate || !Number.isFinite(+ackDate) || !(result.AckNoStr || result.AckNo)
    || document.Irn !== result.Irn || signedInvoice.data.Irn !== result.Irn
    || String(document.DocNo).toUpperCase() !== payload.DocDtls.No || document.DocTyp !== payload.DocDtls.Typ
    || document.DocDt !== payload.DocDtls.Dt || document.SellerGstin !== payload.SellerDtls.Gstin
    || document.BuyerGstin !== payload.BuyerDtls.Gstin
    || Number(document.TotInvVal) !== payload.ValDtls.TotInvVal
    || [signed, signedInvoice].some(item => !item.issuer || /sandbox|test/i.test(item.issuer) !== (environment === 'sandbox'))) {
    throw new GstzenError('GSTZen returned an IRN but its signed details did not match this invoice or environment.', 'RECONCILIATION_REQUIRED');
  }
  return {
    irn: result.Irn, ackNo: String(result.AckNoStr || result.AckNo), ackDate,
    signedQrCode: result.SignedQRCode, signedInvoice: result.SignedInvoice, generatedAt: ackDate,
  };
}

export function recoveredInvoiceResponse(result) {
  const keys = JSON.parse(process.env.GSTZEN_IRP_SIGNING_PUBLIC_KEYS || '{}');
  for (const value of [result.SignedInvoice, result.SignedQRCode]) {
    if (typeof value !== 'string' || value.length > 250000) throw new Error('Paste the signed invoice and signed QR payloads.');
    const [encodedHeader, data, signature] = value.split('.');
    const header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8'));
    const key = Object.hasOwn(keys, header.kid) && keys[header.kid];
    if (!key || header.alg !== 'RS256' || !data || !signature
      || !verify('RSA-SHA256', Buffer.from(encodedHeader + '.' + data), key, Buffer.from(signature, 'base64url'))) {
      throw new Error('The signed payload could not be verified with the configured IRP signing key.');
    }
  }
  const { data } = parseSigned(result.SignedInvoice);
  return { ...result, Irn: data.Irn, AckNo: data.AckNo, AckDt: data.AckDt, IrnStatus: 'GEN' };
}

export function readEwbResponse(result) {
  const number = result.EwbNo || result.ewayBillNo || result.ewbNo;
  const validTill = gstDate(result.EwbValidTill || result.validUpto);
  const isActive = result.EwbStatus ? result.EwbStatus === 'GEN' : Number(result.status) === 1 || result.status === 'ACT';
  if (!isActive || !/^\d{12}$/.test(number || '')) throw providerRejection(result);
  if (!validTill || !Number.isFinite(+validTill)) {
    const error = new GstzenError('GSTZen returned an E-Way Bill without Part B validity.', 'RECONCILIATION_REQUIRED');
    error.ewbNo = String(number);
    throw error;
  }
  return {
    ewbNo: String(number), generatedAt: gstDate(result.EwbDt || result.ewayBillDate), validTill,
    uuid: result.uuid, pdfUrl: result.EWayBillPdfUrl, qrCodeUrl: result.EWayBillQrCodeUrl,
    distance: Number(result.Distance ?? result.actualDist) || undefined,
  };
}

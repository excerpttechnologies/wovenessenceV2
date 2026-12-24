import { isValidGstin, normalizeGstin } from '../gstin.js';
import { r2, splitGst } from '../storeSell.js';
import { invoiceItemIdentities, invoiceTaxKey } from '../storeInvoiceDisplay.js';

const units = new Set('BAG BAL BDL BKL BOU BOX BTL BUN CAN CBM CCM CMS CTN DOZ DRM GGK GMS GRS GYD KGS KLR KME LTR MLT MTR NOS PAC PCS PRS QTL ROL SET SQF SQM SQY TBS TGM THD TON TUB UGS UNT YDS OTH'.split(' '));
const unitAliases = {
  PC: 'PCS', 'PC(S)': 'PCS', PIECE: 'PCS', PIECES: 'PCS', PS: 'PCS', PICES: 'PCS',
  METRE: 'MTR', METER: 'MTR', METRES: 'MTR', METERS: 'MTR', MTRS: 'MTR', MTS: 'MTR',
  DOZEN: 'DOZ', DOZENS: 'DOZ',
  NO: 'NOS', NUMBER: 'NOS', NUMBERS: 'NOS',
  KG: 'KGS', KILOGRAM: 'KGS', KILOGRAMS: 'KGS',
  GM: 'GMS', GRAM: 'GMS', GRAMS: 'GMS',
  YARD: 'YDS', YARDS: 'YDS',
  '1PC X 1 BOX': 'BOX', '6 PCS BOX': 'BOX', '1X6 PC BOX': 'BOX',
};
export const normalizeUqc = (raw) => {
  const clean = text(raw).toUpperCase().replace(/\s+/g, ' ').replace(/\.+$/, '');
  return unitAliases[clean] || clean;
};
/* GST UQC for documents outside INV-01 (e.g. the GRT E-Way Bill payload):
   returns the NIC code, or '' when the unit is not in the supported set. */
export function gstUqc(uom) {
  const unit = normalizeUqc(uom);
  return units.has(unit) ? unit : '';
}
const text = value => String(value ?? '').trim();
const amount = (value, field) => {
  if (value == null || value === '' || !Number.isFinite(Number(value))) throw new Error(field + ' is missing or invalid.');
  return Number(value);
};
const nonNegativeMoney = (value, field) => {
  const saved = amount(value, field);
  if (saved < 0) throw new Error(field + ' cannot be negative.');
  return r2(saved);
};
const equal = (field, saved, expected) => {
  if (r2(amount(saved, field)) !== r2(expected)) throw new Error(field + ' is ' + saved + ' in ERP and ' + r2(expected) + ' in INV-01.');
};
const required = (value, field, max) => {
  const fieldValue = text(value);
  if (!fieldValue || fieldValue.length > max) throw new Error(field + ' is required and must have at most ' + max + ' characters.');
  return fieldValue;
};
export const indiaDate = value => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata' }).format(new Date(value));
export function gstDate(value) {
  if (!value) return undefined;
  const input = String(value);
  const slash = input.match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2})(?: (AM|PM))?$/);
  const iso = input.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})$/);
  if (slash) {
    const [, day, month, year, hour, minute, second, meridiem] = slash;
    const hours = meridiem ? Number(hour) % 12 + (meridiem === 'PM' ? 12 : 0) : Number(hour);
    return new Date(year + '-' + month + '-' + day + 'T' + String(hours).padStart(2, '0') + ':' + minute + ':' + second + '+05:30');
  }
  if (iso) return new Date(iso[1] + 'T' + iso[2] + '+05:30');
  const parsed = new Date(input);
  return Number.isFinite(parsed.getTime()) ? parsed : undefined;
}

export function validGstin(value) {
  if (!isValidGstin(value)) return false;
  const gstin = normalizeGstin(value);
  const state = Number(gstin.slice(0, 2));
  if (!(state >= 1 && state <= 38) && state !== 97) return false;
  const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const sum = [...gstin.slice(0, 14)].reduce((total, char, index) => {
    const product = alphabet.indexOf(char) * (index % 2 === 0 ? 1 : 2);
    return total + Math.floor(product / 36) + product % 36;
  }, 0);
  return alphabet[(36 - sum % 36) % 36] === gstin[14];
}

export function savedInvoiceLines(items) {
  return Array.isArray(items) ? items.map(line => ({
    ...line,
    itemName: line.itemName || line['Item Name'],
    hsn: line.hsn || line['HSN Code'] || line.HSN,
    qty: line.qty ?? line.quantity ?? line.QTY,
    uom: line.uom || line.UOM,
    unitRate: line.unitRate ?? line['Unit Rate'],
    beforeTax: line.beforeTax ?? line['Before Tax'],
    gstPct: line.gstPct ?? line.gstRate ?? (/^\d+(?:\.\d+)?%?$/.test(text(line['GST Slab'])) ? Number(text(line['GST Slab']).replace('%', '')) : undefined),
    igst: line.igst ?? line['IGST Amount'],
    cgst: line.cgst ?? line['CGST Amount'],
    sgst: line.sgst ?? line['SGST Amount'],
    netAmount: line.netAmount ?? line['Net Amount'],
  })) : [];
}

export function invoiceGst(taxable, gstPct, mode) {
  if (mode === 'igst') return splitGst(taxable, gstPct, mode);
  // Work in paise and hundredths of a percent so half-paisa ties round consistently.
  const half = Math.round(Math.round(taxable * 100) * Math.round(gstPct * 100) / 20000) / 100;
  return { igst: 0, cgst: half, sgst: half };
}

function address(party, label) {
  if (!/^\d{6}$/.test(text(party.pin))) throw new Error(label + ' PIN must contain six digits.');
  return {
    Addr1: required(party.address, label + ' address', 100),
    ...(party.address2 ? { Addr2: required(party.address2, label + ' address line 2', 100) } : {}),
    Loc: required(party.city, label + ' city', 50),
    Pin: Number(party.pin),
  };
}

function partyDetails(party, label, unregistered = false) {
  if (!unregistered && !validGstin(party.gstin)) throw new Error(label + ' GSTIN is invalid.');
  return {
    Gstin: unregistered ? 'URP' : party.gstin,
    LglNm: required(party.legalName, label + ' legal name', 100),
    ...(party.tradeName ? { TrdNm: required(party.tradeName, label + ' trade name', 100) } : {}),
    ...address(party, label),
    Stcd: unregistered ? required(party.stateCode, label + ' state code', 2) : party.gstin.slice(0, 2),
  };
}

function consolidateValidatedRows(rows, keys, mode) {
  const groups = new Map();
  const replacements = new Map();
  const removed = new Set();
  const moneyFields = ['TotAmt', 'Discount', 'AssAmt', 'IgstAmt', 'CgstAmt', 'SgstAmt', 'TotItemVal'];
  for (const [index, key] of keys.entries()) {
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(index);
  }
  for (const indexes of groups.values()) {
    if (indexes.length < 2) continue;
    const lines = indexes.map(index => rows[index]);
    if (lines.some(line => 'CesAmt' in line || Number(line.Qty.toFixed(3)) !== line.Qty)) continue;
    const Qty = lines.reduce((sum, line) => sum + Math.round(line.Qty * 1000), 0) / 1000;
    const amounts = Object.fromEntries(moneyFields.map(field =>
      [field, lines.reduce((sum, line) => sum + Math.round(line[field] * 100), 0) / 100]));
    const UnitPrice = Number((amounts.TotAmt / Qty).toFixed(3));
    const expected = invoiceGst(amounts.AssAmt, lines[0].GstRt, mode);
    // A displayed average may be rounded. The statutory price must reproduce the saved gross and tax.
    if (Qty >= 1e10 || r2(Qty * UnitPrice) !== amounts.TotAmt || r2(amounts.TotAmt - amounts.Discount) !== amounts.AssAmt
      || amounts.IgstAmt !== expected.igst || amounts.CgstAmt !== expected.cgst || amounts.SgstAmt !== expected.sgst) continue;
    replacements.set(indexes[0], { ...lines[0], ...amounts, Qty, UnitPrice });
    for (const index of indexes.slice(1)) removed.add(index);
  }
  return rows.flatMap((row, index) => removed.has(index) ? [] : [replacements.get(index) ?? row]);
}

export function buildINV01(invoice, { seller, buyer, dispatch, ship, transport, standalone = false, consolidate = false, docType = 'INV', docNo, docDate, refDtls } = {}) {
  const no = text(docNo || (docType === 'CRN' ? invoice.returnNo : '') || invoice.invoiceNo || invoice.salesInvoiceNo);
  if (!/^[1-9A-Z][A-Z0-9/-]{0,15}$/.test(no)) throw new Error('Saved document number is invalid for INV-01: ' + no);
  const SellerDtls = partyDetails(seller, 'Seller');
  const BuyerDtls = partyDetails(buyer, 'Buyer', standalone && !buyer.gstin);
  BuyerDtls.Pos = buyer.placeOfSupply || BuyerDtls.Stcd;
  if (!/^(0[1-9]|[12][0-9]|3[0-8]|97)$/.test(BuyerDtls.Pos)) throw new Error('Place of supply is invalid.');
  const mode = SellerDtls.Stcd === BuyerDtls.Pos ? 'cgst_sgst' : 'igst';
  if (invoice.gstMode && invoice.gstMode !== mode) throw new Error('Saved GST mode ' + invoice.gstMode + ' conflicts with place of supply ' + BuyerDtls.Pos + '.');
  if (!invoice.items?.length) throw new Error('Invoice has no saved items.');
  const source = savedInvoiceLines(invoice.items);
  const rawValidated = source.map((line, index) => {
    const label = 'Line ' + (index + 1);
    const HsnCd = text(line.hsn || line.hsnCode);
    if (!/^(\d{4}|\d{6}|\d{8})$/.test(HsnCd)) throw new Error(label + ' HSN is missing or invalid.');
    if (!standalone && HsnCd.length < 6) throw new Error(label + ' HSN ' + HsnCd + ' must contain at least six digits for GSTZen e-invoicing.');
    const uom = text(line.uom || line.unit).toUpperCase();
    const Unit = normalizeUqc(uom);
    if (!units.has(Unit)) throw new Error(label + ' GST UQC is unsupported: ' + uom);
    const Qty = amount(line.qty ?? line.quantity, label + ' quantity');
    if (Qty <= 0) throw new Error(label + ' quantity must be positive.');
    const AssAmt = nonNegativeMoney(line.beforeTax ?? line.taxableAmount ?? line.taxableValue, label + ' taxable amount');
    const rate = amount(line.unitRate ?? line.rate, label + ' unit rate');
    const TotItemVal = r2(amount(line.netAmount ?? line.totalAmount ?? line.netValue, label + ' net amount'));
    const IgstAmt = nonNegativeMoney(line.igst ?? line.igstAmount ?? 0, label + ' IGST');
    const CgstAmt = nonNegativeMoney(line.cgst ?? line.cgstAmount ?? 0, label + ' CGST');
    const SgstAmt = nonNegativeMoney(line.sgst ?? line.sgstAmount ?? 0, label + ' SGST');
    if (rate < 0) throw new Error(label + ' unit rate cannot be negative.');
    const GstRt = amount(line.gstPct ?? line.gstRate, label + ' GST rate');
    const expected = invoiceGst(AssAmt, GstRt, mode);
    if (CgstAmt !== SgstAmt) throw new Error(label + ' saved CGST (' + CgstAmt + ') and SGST (' + SgstAmt + ') differ. GSTZen requires equal amounts.');
    equal(label + ' IGST', IgstAmt, expected.igst);
    equal(label + ' CGST', CgstAmt, expected.cgst);
    equal(label + ' SGST', SgstAmt, expected.sgst);
    equal(label + ' total', TotItemVal, AssAmt + IgstAmt + CgstAmt + SgstAmt);
    const divisor = line.taxInclusive === true ? 1 + GstRt / 100 : 1;
    const UnitPrice = Number((rate / divisor).toFixed(3));
    const TotAmt = r2(Qty * UnitPrice);
    const Discount = r2(TotAmt - AssAmt);
    if (Discount < 0) throw new Error(label + ' taxable amount ' + AssAmt + ' exceeds gross amount ' + TotAmt + '.');
    const CessRt = Number(line.cessPct ?? line.cessRate ?? 0) || 0;
    const CessAmt = nonNegativeMoney(line.cess ?? line.cessAmount ?? 0, label + ' Cess');
    const PrdDesc = required(line.itemName || line.printDescription || line.description, label + ' description', 300);
    return {
      PrdDesc, IsServc: 'N', HsnCd, Qty, Unit, UnitPrice, TotAmt, Discount, AssAmt, GstRt, IgstAmt, CgstAmt, SgstAmt,
      ...(CessRt > 0 || CessAmt > 0 ? { CesRt: CessRt, CesAmt: CessAmt } : {}),
      TotItemVal,
    };
  });

  const finalRows = consolidate ? consolidateValidatedRows(rawValidated, invoiceItemIdentities(source).map((identity, index) => {
    const line = source[index];
    const row = rawValidated[index];
    return JSON.stringify([identity, ...invoiceTaxKey({ ...line, uom: row.Unit, gstMode: mode }, invoice), line.taxInclusive === true]);
  }), mode) : rawValidated;
  const ItemList = finalRows.map((row, index) => ({
    SlNo: String(index + 1),
    ...row,
  }));
  const sum = key => r2(ItemList.reduce((total, line) => total + line[key], 0));
  const ValDtls = {
    AssVal: sum('AssAmt'), CgstVal: sum('CgstAmt'), SgstVal: sum('SgstAmt'), IgstVal: sum('IgstAmt'),
    RndOffAmt: r2(amount(invoice.roundOff ?? 0, 'Round off') + amount(invoice.payableRounding ?? 0, 'Payable rounding')), TotInvVal: amount(invoice.netValue, 'Invoice total'),
  };
  equal('Taxable value', invoice.taxableValue, ValDtls.AssVal);
  for (const [saved, payload] of [['igstTotal', 'IgstVal'], ['cgstTotal', 'CgstVal'], ['sgstTotal', 'SgstVal']]) {
    if (invoice[saved] != null) equal(saved, invoice[saved], ValDtls[payload]);
  }
  equal('Invoice total', ValDtls.TotInvVal, sum('TotItemVal') + ValDtls.RndOffAmt);
  return {
    Version: '1.1', TranDtls: { TaxSch: 'GST', SupTyp: 'B2B', RegRev: 'N', IgstOnIntra: 'N' },
    DocDtls: { Typ: docType, No: no, Dt: indiaDate(docDate || (docType === 'CRN' ? invoice.returnDate : '') || invoice.invoiceDate || invoice.createdAt) },
    SellerDtls, BuyerDtls, ItemList, ValDtls,
    ...(refDtls ? { RefDtls: refDtls } : {}),
    ...(dispatch ? { DispDtls: { Nm: required(dispatch.legalName, 'Dispatch name', 60), ...address(dispatch, 'Dispatch'), Stcd: dispatch.stateCode } } : {}),
    ...(ship ? { ShipDtls: partyDetails(ship, 'Ship-to', !ship.gstin) } : {}),
    ...(transport ? { EwbDtls: transport } : {}),
  };
}

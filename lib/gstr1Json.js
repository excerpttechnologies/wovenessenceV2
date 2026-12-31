
import { stateCodeFromName } from '@/lib/gstLookup';

/* GSTR-1 JSON for manual upload on the GST portal (31-12-2026).
   "Download All JSON" on /admin/reports/gst-summary. Read-only.

   Input: the same per-GSTIN sheets the GSTR-1 Excel export uses
   ({ sheet, headers, rows: [[cells]] }, headers = the tab / template column
   names), plus an 'exemp' sheet (Nil rated / exempted / non-GST). The rows are
   turned into the GSTR-1 JSON the way GST Returns Offline Tool V3.2.4 does it
   (returns_<date>_R1_<GSTIN>_offline.json), following the official GSTR-1
   schema v4.1 (lib/gst/gstr1-schema-v4.1.json):
     - dates dd-mm-yyyy, place of supply as the 2-digit state code,
       reverse charge Y/N, invoice type R / SEWP / SEWOP / DE / CBW,
       UQC as the code (MTR), month as MMYYYY (omon)
     - item num = rate x 100 + 1 (5% -> 501), as the Offline Tool numbers them
     - sheets without tax columns (B2B, B2CL, B2CS, notes, amendments) get
       the tax from the rate, as the Offline Tool does: IGST when the place of
       supply is outside the supplier's state, else half CGST + half SGST.
       HSN rows keep the tax amounts the report gives.
   Separate from lib/gstr1Export.js (the Excel export) - nothing is shared,
   so the Excel file does not change. Amounts are never changed: problems
   are returned as issues. ECO sheets are not put in the JSON (user,
   31-12-2026: own-website sales are already in B2CS / HSN, and the ECO
   tables need an e-commerce operator GSTIN). */

export const OFFLINE_VERSION = 'GST3.2.4';

/* ------------------------------------------------------------ helpers --- */

const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const blank = (v) => v === null || v === undefined || String(v).trim() === '';
const up = (v) => String(v ?? '').trim().toUpperCase();

/* money in whole paise, so totals carry no floating-point error */
function toPaise(v) {
  if (blank(v)) return 0;
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}
const rupees = (p) => Math.round(p) / 100;
const num = (v) => {
  if (blank(v)) return 0;
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : NaN;
};
const qty2 = (n) => Math.round(n * 100) / 100;

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/* dd-mm-yyyy (GST JSON date), or null */
export function jsonDate(value) {
  if (blank(value)) return null;
  if (value instanceof Date) return fromDate(value);
  const s = String(value).trim();
  let m = s.match(/^(\d{1,2})[-/ ]([A-Za-z]{3})[A-Za-z]*[-/ ](\d{2}|\d{4})$/);
  if (m) {
    const mo = MONTHS.indexOf(m[2].toUpperCase());
    if (mo < 0) return null;
    return check(Number(m[1]), mo + 1, m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]));
  }
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) return check(Number(m[1]), Number(m[2]), Number(m[3]));
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return check(Number(m[3]), Number(m[2]), Number(m[1]));
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : fromDate(d);

  function fromDate(d) {
    const ist = new Date(d.getTime() + 330 * 60000); // India time
    return check(ist.getUTCDate(), ist.getUTCMonth() + 1, ist.getUTCFullYear());
  }
  function check(dd, mm, yyyy) {
    const d = new Date(Date.UTC(yyyy, mm - 1, dd));
    if (d.getUTCFullYear() !== yyyy || d.getUTCMonth() !== mm - 1 || d.getUTCDate() !== dd) return null;
    return `${String(dd).padStart(2, '0')}-${String(mm).padStart(2, '0')}-${yyyy}`;
  }
}

/* "29-Karnataka" / "29" / "KARNATAKA" -> "29", or null */
function posCode(value) {
  if (blank(value)) return null;
  const s = String(value).trim();
  const m = s.match(/^(\d{1,2})(?:\s*-|$)/);
  if (m) {
    const c = m[1].padStart(2, '0');
    return /^(3[0-8]|[12][0-9]|0[1-9]|96|97)$/.test(c) ? c : null;
  }
  return stateCodeFromName(s.replace(/^\d+\s*-\s*/, '')) || null;
}

const UQC_CODES = new Set(['BAG', 'BAL', 'BDL', 'BKL', 'BOU', 'BOX', 'BTL', 'BUN', 'CAN', 'CBM', 'CCM', 'CMS',
  'CTN', 'DOZ', 'DRM', 'GGK', 'GMS', 'GRS', 'GYD', 'KGS', 'KLR', 'KME', 'LTR', 'MLT', 'MTR', 'MTS', 'NOS', 'PAC',
  'PCS', 'PRS', 'QTL', 'ROL', 'SET', 'SQF', 'SQM', 'SQY', 'TBS', 'TGM', 'THD', 'TON', 'TUB', 'UGS', 'UNT', 'YDS', 'OTH', 'NA']);
const UQC_ALIASES = {
  MTRS: 'MTR', METER: 'MTR', METERS: 'MTR', METRE: 'MTR', METRES: 'MTR', MT: 'MTR',
  PC: 'PCS', PIECE: 'PCS', PIECES: 'PCS', NO: 'NOS', NUMBER: 'NOS', NUMBERS: 'NOS', NUM: 'NOS',
  KG: 'KGS', KILOGRAM: 'KGS', KILOGRAMS: 'KGS', GM: 'GMS', GRAM: 'GMS', GRAMS: 'GMS',
  SETS: 'SET', PAIR: 'PRS', PAIRS: 'PRS', BOXES: 'BOX', UNIT: 'UNT', UNITS: 'UNT', DOZEN: 'DOZ',
  LTRS: 'LTR', LITRE: 'LTR', LITRES: 'LTR', ROLL: 'ROL', ROLLS: 'ROL', PACK: 'PAC', PACKS: 'PAC',
};
function uqcCode(value) {
  if (blank(value)) return null;
  const s = up(value);
  const code = UQC_ALIASES[s] || s.split('-')[0].trim();
  return UQC_CODES.has(code) ? code : (UQC_ALIASES[code] || null);
}

const INV_TYPES = [
  ['regular b2b', 'R'], ['regular', 'R'], ['r', 'R'],
  ['sez supplies with payment', 'SEWP'], ['sewp', 'SEWP'],
  ['sez supplies without payment', 'SEWOP'], ['sewop', 'SEWOP'],
  ['deemed exp', 'DE'], ['deemed export', 'DE'], ['de', 'DE'],
  ['intra-state supplies attracting igst', 'CBW'], ['cbw', 'CBW'],
];
const invType = (v) => (INV_TYPES.find(([k]) => k === norm(v)) || [])[1] || null;

const DOC_TYPES = [
  'Invoices for outward supply', 'Invoices for inward supply from unregistered person', 'Revised Invoice',
  'Debit Note', 'Credit Note', 'Receipt Voucher', 'Payment Voucher', 'Refund Voucher',
  'Delivery Challan for job work', 'Delivery Challan for supply on approval',
  'Delivery Challan in case of liquid gas',
  'Delivery Challan in case other than by way of supply (excluding at S no. 9 to 11)',
];
function docType(value) {
  const s = norm(value);
  const i = DOC_TYPES.findIndex((d) => norm(d) === s);
  if (i >= 0) return { doc_num: i + 1, doc_typ: DOC_TYPES[i] };
  if (s.includes('other than')) return { doc_num: 12, doc_typ: DOC_TYPES[11] };
  return null;
}

const GSTIN_RX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z][Z1-9A-J][0-9A-Z]$/;
const UIN_RX = /^[0-9]{4}[A-Z]{3}[0-9]{5}[UO]N[A-Z0-9]$/;
const NRTP_RX = /^[0-9]{4}[A-Z]{3}[0-9]{5}NR[0-9A-Z]$/;
const TDS_RX = /^[0-9]{2}[A-Z]{4}[A-Z0-9][0-9]{4}[A-Z][1-9A-Z]D[0-9A-Z]$/;
const ETIN_RX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]C[0-9A-Z]$/;
const INUM_RX = /^(?=.{1,16}$)([/\-0]*[a-zA-Z0-9/-]*[a-zA-Z1-9]+[a-zA-Z0-9/-]*)$/;
const RATES = [0, 0.1, 0.25, 1, 1.5, 3, 5, 6, 7.5, 12, 18, 28, 40];

/* financial year "2026-27" + month "NOVEMBER" / 11 -> "112026" */
function omon(fy, month) {
  const y = String(fy ?? '').match(/^(\d{4})/);
  if (!y) return null;
  let m = Number(month);
  if (!Number.isInteger(m)) m = MONTHS.indexOf(up(month).slice(0, 3)) + 1;
  if (!(m >= 1 && m <= 12)) return null;
  const year = m >= 4 ? Number(y[1]) : Number(y[1]) + 1;
  return `${String(m).padStart(2, '0')}${year}`;
}

/* filing period from the report dates: one month, or one quarter (QRMP) */
export function filingPeriod(fromDate, toDate) {
  const f = jsonDate(fromDate);
  const t = jsonDate(toDate);
  if (!f || !t) return { error: 'Date From / Date To are not valid dates.' };
  const [, fm, fy] = f.split('-').map(Number);
  const [, tm, ty] = t.split('-').map(Number);
  const fp = `${String(tm).padStart(2, '0')}${ty}`;
  if (fm === tm && fy === ty) return { fp };
  const quarterEnd = [3, 6, 9, 12].includes(tm);
  if (quarterEnd && fy === ty && fm === tm - 2) {
    return { fp, info: `Date range is a quarter: filed as tax period ${fp} (quarterly return).` };
  }
  return { fp, error: 'GSTR-1 is filed per month (or per quarter). Set Date From and Date To within one month (or one quarter) and search again.' };
}

/* the Offline Tool's file name: returns_<ddmmyyyy>_R1_<GSTIN>_offline.json */
export function gstr1JsonFileName(gstin, now = new Date()) {
  const ist = new Date(now.getTime() + 330 * 60000);
  const d = `${String(ist.getUTCDate()).padStart(2, '0')}${String(ist.getUTCMonth() + 1).padStart(2, '0')}${ist.getUTCFullYear()}`;
  return `returns_${d}_R1_${up(gstin) || 'NO-GSTIN'}_offline.json`;
}

/* ------------------------------------------------------------- builder --- */

/* sheets whose data has no place in this JSON (ECO - see note above) */
const ECO_SHEETS = ['eco', 'ecoa', 'ecob2b', 'ecourp2b', 'ecob2c', 'ecoab2b', 'ecourp2c', 'ecoab2c', 'ecoaurp2b', 'ecoaurp2c'];

/* ({ gstin, fromDate, toDate, sheets }) -> { json, issues, totals } */
export function buildGstr1Json({ gstin, fromDate, toDate, sheets = [] }) {
  const issues = [];
  const add = (level, section, ref, field, message, expected = '') => issues.push({
    level, sheet: section, row: ref || '', column: field || '', message: expected ? `${message} Expected: ${expected}` : message,
  });

  const own = up(gstin);
  if (!own) add('error', '', '', 'gstin', 'This location has no GSTIN. Add it in Company Locations (or the business) first.');
  else if (!GSTIN_RX.test(own)) add('error', '', '', 'gstin', `Supplier GSTIN "${own}" is not valid.`, '15-character GSTIN');
  const ownState = own.slice(0, 2);
  const period = filingPeriod(fromDate, toDate);
  if (period.error) add('error', '', '', 'fp', period.error);
  if (period.info) add('info', '', '', 'fp', period.info);

  /* invoice-level sheets: an exact repeat of a row is dropped (as the Excel
     export does); summary sheets are added together instead */
  const SUMMARY = new Set(['b2cs', 'b2csa', 'hsn(b2b)', 'hsn(b2c)', 'exemp']);
  const bySheet = new Map();
  sheets.forEach((s) => {
    const name = norm(s.sheet);
    const list = bySheet.get(name) || [];
    const headers = (s.headers || []).map(norm);
    const seen = new Set();
    let dups = 0;
    (s.rows || []).forEach((cells) => {
      if (!Array.isArray(cells) || cells.every(blank)) return;
      /* empty DOCS rows (no serial numbers) are left out later, with a note */
      const emptyDoc = name === 'docs' && blank(cells[headers.indexOf('sr. no. from')]) && blank(cells[headers.indexOf('sr. no. to')]);
      if (!SUMMARY.has(name) && !emptyDoc) {
        const k = JSON.stringify(cells);
        if (seen.has(k)) { dups += 1; return; }
        seen.add(k);
      }
      list.push((h) => {
        const i = headers.indexOf(norm(h));
        return i < 0 ? '' : cells[i];
      });
    });
    if (dups) add('warning', name.toUpperCase(), '', '', `${dups} exact duplicate row(s) left out (the same row was reported twice).`);
    bySheet.set(name, list);
  });
  const rowsOf = (name) => bySheet.get(name) || [];

  ECO_SHEETS.forEach((name) => {
    const n = rowsOf(name).length;
    if (n) {
      add('info', name.toUpperCase(), '', '', `${n} row(s) not put in the JSON: own-website sales are already in B2CS / HSN; the e-commerce tables need an e-commerce operator GSTIN (C at the 14th place), not your own.`);
    }
  });

  /* ---- shared field readers (each logs its own issue) ---- */
  const ctx = (section, ref) => ({
    date(h, value) {
      const d = jsonDate(value);
      if (!d) add('error', section, ref, h, `"${value ?? ''}" is not a valid date.`, 'dd-mm-yyyy');
      return d;
    },
    pos(h, value) {
      const c = posCode(value);
      if (!c) add('error', section, ref, h, `"${value ?? ''}" is not a valid place of supply.`, '2-digit state code (e.g. 29) or state name');
      return c;
    },
    docNo(h, value) {
      const s = String(value ?? '').trim();
      if (!INUM_RX.test(s)) add('error', section, ref, h, `"${s}" is not a valid document number.`, 'up to 16 characters: letters, digits, / and -, not all zeros');
      return s;
    },
    rate(h, value) {
      const r = num(value);
      if (!Number.isFinite(r) || !RATES.includes(r)) add('error', section, ref, h, `Rate "${value ?? ''}" is not a GST rate.`, RATES.join(', '));
      return r;
    },
    money(h, value, required = true) {
      if (blank(value)) {
        if (required) add('error', section, ref, h, 'Required value is empty.', 'amount');
        return 0;
      }
      const p = toPaise(value);
      if (Number.isNaN(p)) { add('error', section, ref, h, `"${value}" is not a number.`, 'amount'); return 0; }
      return p;
    },
    ctin(h, value) {
      const s = up(value);
      if (!(GSTIN_RX.test(s) || UIN_RX.test(s) || NRTP_RX.test(s) || TDS_RX.test(s))) {
        add('error', section, ref, h, `"${s}" is not a valid recipient GSTIN/UIN.`, '15-character GSTIN/UIN');
      } else if (s === own) {
        add('error', section, ref, h, 'Recipient GSTIN is the supplier\'s own GSTIN.', 'the buyer\'s GSTIN');
      }
      return s;
    },
    etin(value) {
      const s = up(value);
      if (!s) return '';
      if (!ETIN_RX.test(s)) {
        add('warning', section, ref, 'E-Commerce GSTIN', `"${s}" is not an e-commerce operator GSTIN (C at the 14th place); left out of the JSON.`);
        return '';
      }
      return s;
    },
    diff(value) {
      if (!blank(value) && Number(value) === 65) {
        add('error', section, ref, 'Applicable % of Tax Rate', 'The 65% differential rate cannot be given in the GSTR-1 JSON schema v4.1.');
      }
    },
    yn(h, value) {
      const s = up(value);
      const v = s === 'Y' || s === 'YES' ? 'Y' : s === 'N' || s === 'NO' || s === '' ? 'N' : null;
      if (!v) add('error', section, ref, h, `"${value}" must be Y or N.`, 'Y / N');
      return v || 'N';
    },
  });

  /* tax from the rate, as the Offline Tool computes it (paise) */
  const tax = (txP, rt, inter) => (inter
    ? { iamt: Math.round((txP * rt) / 100) }
    : { camt: Math.round((txP * rt) / 200), samt: Math.round((txP * rt) / 200) });
  const itmNum = (rt) => Math.round(rt * 100) + 1;
  const det = (txP, rt, csP, inter) => {
    const t = tax(txP, rt, inter);
    const out = { txval: rupees(txP), rt };
    if ('iamt' in t) out.iamt = rupees(t.iamt);
    if ('camt' in t) { out.camt = rupees(t.camt); out.samt = rupees(t.samt); }
    out.csamt = rupees(csP);
    return out;
  };
  /* add an item line to an invoice/note: same rate twice -> one line */
  function addItem(itemsMap, rt, txP, csP) {
    const cur = itemsMap.get(rt) || { txP: 0, csP: 0 };
    cur.txP += txP; cur.csP += csP;
    itemsMap.set(rt, cur);
  }

  const json = { gstin: own, fp: period.fp || '', version: OFFLINE_VERSION, hash: 'hash' };
  const totals = {};
  const seenInvoices = new Map(); // inum -> section, for duplicates across sections
  const noteDup = (section, ref, inum) => {
    const k = up(inum);
    if (!k) return;
    if (seenInvoices.has(k) && seenInvoices.get(k) !== `${section}`) {
      add('error', section, ref, 'Invoice Number', `Invoice number ${inum} is also reported in ${seenInvoices.get(k)}.`, 'each invoice reported once');
    }
    if (!seenInvoices.has(k)) seenInvoices.set(k, section);
  };

  /* ---- B2B / B2BA ---- */
  function buildB2b(sheet, section, amended) {
    const parties = new Map();
    rowsOf(sheet).forEach((g, i) => {
      const inumH = amended ? 'Revised Invoice Number' : 'Invoice Number';
      const idtH = amended ? 'Revised Invoice date' : 'Invoice date';
      const ref = String(g(inumH) || `row ${i + 1}`);
      const c = ctx(section, ref);
      const ctin = c.ctin('GSTIN/UIN of Recipient', g('GSTIN/UIN of Recipient'));
      const inum = c.docNo(inumH, g(inumH));
      const key = up(inum);
      const party = parties.get(ctin) || new Map();
      parties.set(ctin, party);
      let inv = party.get(key);
      if (!inv) {
        const typ = invType(g('Invoice Type'));
        if (!typ) add('error', section, ref, 'Invoice Type', `"${g('Invoice Type')}" is not an invoice type.`, 'Regular B2B, SEZ supplies with/without payment, Deemed Exp, Intra-State supplies attracting IGST');
        inv = {
          inum,
          idt: c.date(idtH, g(idtH)),
          valP: c.money('Invoice Value', g('Invoice Value')),
          pos: c.pos('Place Of Supply', g('Place Of Supply')),
          rchrg: c.yn('Reverse Charge', g('Reverse Charge')),
          inv_typ: typ || 'R',
          etin: c.etin(g('E-Commerce GSTIN')),
          items: new Map(),
        };
        if (amended) {
          inv.oinum = c.docNo('Original Invoice Number', g('Original Invoice Number'));
          inv.oidt = c.date('Original Invoice date', g('Original Invoice date'));
        }
        party.set(key, inv);
        if (!amended) noteDup(section, ref, inum);
      }
      c.diff(g('Applicable % of Tax Rate'));
      addItem(inv.items, c.rate('Rate', g('Rate')), c.money('Taxable Value', g('Taxable Value')), c.money('Cess Amount', g('Cess Amount'), false));
    });
    const out = [];
    let txP = 0; let valP = 0; let count = 0;
    parties.forEach((invs, ctin) => {
      const inv = [];
      invs.forEach((v) => {
        const inter = v.inv_typ !== 'R' || (v.pos && v.pos !== ownState);
        const itms = [...v.items].map(([rt, a]) => {
          txP += a.txP;
          const d = v.inv_typ === 'SEWOP'
            ? { txval: rupees(a.txP), rt, iamt: 0, csamt: rupees(a.csP) }
            : det(a.txP, rt, a.csP, inter);
          return { num: itmNum(rt), itm_det: d };
        });
        valP += v.valP; count += 1;
        inv.push({
          inum: v.inum,
          idt: v.idt || '',
          ...(amended ? { oinum: v.oinum, oidt: v.oidt || '' } : {}),
          val: rupees(v.valP),
          pos: v.pos || '',
          rchrg: v.rchrg,
          inv_typ: v.inv_typ,
          ...(v.etin ? { etin: v.etin } : {}),
          itms,
        });
      });
      out.push({ ctin, inv });
    });
    if (out.length) { json[section] = out; totals[section] = { records: count, val: rupees(valP), txval: rupees(txP) }; }
  }
  buildB2b('b2b,sez,de', 'b2b', false);
  buildB2b('b2ba', 'b2ba', true);

  /* ---- B2CL / B2CLA (always inter-state: IGST) ---- */
  function buildB2cl(sheet, section, amended) {
    const byPos = new Map();
    rowsOf(sheet).forEach((g, i) => {
      const inumH = amended ? 'Revised Invoice Number' : 'Invoice Number';
      const idtH = amended ? 'Revised Invoice date' : 'Invoice date';
      const posH = amended ? 'Original Place Of Supply' : 'Place Of Supply';
      const ref = String(g(inumH) || `row ${i + 1}`);
      const c = ctx(section, ref);
      const pos = c.pos(posH, g(posH)) || '';
      const inum = c.docNo(inumH, g(inumH));
      const invs = byPos.get(pos) || new Map();
      byPos.set(pos, invs);
      let inv = invs.get(up(inum));
      if (!inv) {
        inv = { inum, idt: c.date(idtH, g(idtH)), valP: c.money('Invoice Value', g('Invoice Value')), etin: c.etin(g('E-Commerce GSTIN')), items: new Map() };
        if (amended) {
          inv.oinum = c.docNo('Original Invoice Number', g('Original Invoice Number'));
          inv.oidt = c.date('Original Invoice date', g('Original Invoice date'));
        }
        invs.set(up(inum), inv);
        if (!amended) noteDup(section, ref, inum);
      }
      c.diff(g('Applicable % of Tax Rate'));
      addItem(inv.items, c.rate('Rate', g('Rate')), c.money('Taxable Value', g('Taxable Value')), c.money('Cess Amount', g('Cess Amount'), false));
    });
    const out = [];
    let txP = 0; let valP = 0; let count = 0;
    byPos.forEach((invs, pos) => {
      const inv = [];
      invs.forEach((v) => {
        valP += v.valP; count += 1;
        inv.push({
          inum: v.inum,
          idt: v.idt || '',
          ...(amended ? { oinum: v.oinum, oidt: v.oidt || '' } : {}),
          val: rupees(v.valP),
          ...(v.etin ? { etin: v.etin } : {}),
          itms: [...v.items].map(([rt, a]) => {
            txP += a.txP;
            return { num: itmNum(rt), itm_det: { rt, txval: rupees(a.txP), iamt: rupees(Math.round((a.txP * rt) / 100)), csamt: rupees(a.csP) } };
          }),
        });
      });
      out.push({ pos, inv });
    });
    if (out.length) { json[section] = out; totals[section] = { records: count, val: rupees(valP), txval: rupees(txP) }; }
  }
  buildB2cl('b2cl', 'b2cl', false);
  buildB2cl('b2cla', 'b2cla', true);

  /* ---- B2CS (summary: one line per type + POS + rate + e-commerce GSTIN) ---- */
  {
    const lines = new Map();
    rowsOf('b2cs').forEach((g, i) => {
      const ref = `row ${i + 1}`;
      const c = ctx('b2cs', ref);
      const typ = up(g('Type')) || 'OE';
      if (typ !== 'OE' && typ !== 'E') add('error', 'b2cs', ref, 'Type', `"${g('Type')}" must be OE or E.`, 'OE / E');
      const pos = c.pos('Place Of Supply', g('Place Of Supply')) || '';
      const rt = c.rate('Rate', g('Rate'));
      c.diff(g('Applicable % of Tax Rate'));
      const etin = c.etin(g('E-Commerce GSTIN'));
      const key = [typ, pos, rt, etin].join('|');
      const cur = lines.get(key) || { typ: etin ? 'E' : (typ === 'E' ? 'OE' : typ), pos, rt, etin, txP: 0, csP: 0 };
      if (typ === 'E' && !etin) add('warning', 'b2cs', ref, 'Type', 'Type E needs an e-commerce operator GSTIN; filed as OE.');
      cur.txP += c.money('Taxable Value', g('Taxable Value'));
      cur.csP += c.money('Cess Amount', g('Cess Amount'), false);
      lines.set(key, cur);
    });
    const out = [];
    let txP = 0;
    lines.forEach((l) => {
      const inter = l.pos !== ownState;
      txP += l.txP;
      const t = tax(l.txP, l.rt, inter);
      out.push({
        sply_ty: inter ? 'INTER' : 'INTRA',
        rt: l.rt,
        typ: l.typ,
        ...(l.etin ? { etin: l.etin } : {}),
        pos: l.pos,
        txval: rupees(l.txP),
        ...('iamt' in t ? { iamt: rupees(t.iamt) } : { camt: rupees(t.camt), samt: rupees(t.samt) }),
        csamt: rupees(l.csP),
      });
    });
    if (out.length) { json.b2cs = out; totals.b2cs = { records: out.length, txval: rupees(txP) }; }
  }

  /* ---- B2CSA (amended B2CS: grouped by original month + POS + type) ---- */
  {
    const groups = new Map();
    rowsOf('b2csa').forEach((g, i) => {
      const ref = `row ${i + 1}`;
      const c = ctx('b2csa', ref);
      const om = omon(g('Financial Year'), g('Original Month'));
      if (!om) add('error', 'b2csa', ref, 'Original Month', `"${g('Financial Year')} ${g('Original Month')}" is not a valid original month.`, 'Financial Year 2026-27 + month name');
      const typ = up(g('Type')) || 'OE';
      const pos = c.pos('Place Of Supply', g('Place Of Supply')) || '';
      const etin = c.etin(g('E-Commerce GSTIN'));
      c.diff(g('Applicable % of Tax Rate'));
      const key = [om, pos, typ, etin].join('|');
      const grp = groups.get(key) || { omon: om || '', pos, typ: etin ? 'E' : (typ === 'E' ? 'OE' : typ), etin, items: new Map() };
      groups.set(key, grp);
      addItem(grp.items, c.rate('Rate', g('Rate')), c.money('Taxable Value', g('Taxable Value')), c.money('Cess Amount', g('Cess Amount'), false));
    });
    const out = [];
    let txP = 0;
    groups.forEach((grp) => {
      const inter = grp.pos !== ownState;
      out.push({
        omon: grp.omon,
        sply_ty: inter ? 'INTER' : 'INTRA',
        typ: grp.typ,
        ...(grp.etin ? { etin: grp.etin } : {}),
        pos: grp.pos,
        itms: [...grp.items].map(([rt, a]) => {
          txP += a.txP;
          const t = tax(a.txP, rt, inter);
          return { rt, txval: rupees(a.txP), ...('iamt' in t ? { iamt: rupees(t.iamt) } : { camt: rupees(t.camt), samt: rupees(t.samt) }), csamt: rupees(a.csP) };
        }),
      });
    });
    if (out.length) { json.b2csa = out; totals.b2csa = { records: out.length, txval: rupees(txP) }; }
  }

  /* ---- CDNR / CDNRA ---- */
  function noteType(c, value, ref, section) {
    const s = up(value);
    const v = s.startsWith('C') ? 'C' : s.startsWith('D') ? 'D' : null;
    if (!v) add('error', section, ref, 'Note Type', `"${value ?? ''}" must be C (credit) or D (debit).`, 'C / D');
    return v || 'C';
  }
  function buildCdnr(sheet, section, amended) {
    const parties = new Map();
    rowsOf(sheet).forEach((g, i) => {
      const numH = amended ? 'Revised Note Number' : 'Note Number';
      const dtH = amended ? 'Revised Note Date' : 'Note Date';
      const ref = String(g(numH) || `row ${i + 1}`);
      const c = ctx(section, ref);
      const ctin = c.ctin('GSTIN/UIN of Recipient', g('GSTIN/UIN of Recipient'));
      const ntNum = c.docNo(numH, g(numH));
      const party = parties.get(ctin) || new Map();
      parties.set(ctin, party);
      let nt = party.get(up(ntNum));
      if (!nt) {
        const typ = invType(g('Note Supply Type'));
        if (!typ) add('error', section, ref, 'Note Supply Type', `"${g('Note Supply Type')}" is not a supply type.`, 'Regular B2B, SEZ supplies with/without payment, Deemed Exp, Intra-State supplies attracting IGST');
        nt = {
          ntty: noteType(c, g('Note Type'), ref, section),
          nt_num: ntNum,
          nt_dt: c.date(dtH, g(dtH)),
          valP: c.money('Note Value', g('Note Value')),
          pos: c.pos('Place Of Supply', g('Place Of Supply')) || '',
          rchrg: c.yn('Reverse Charge', g('Reverse Charge')),
          inv_typ: typ || 'R',
          items: new Map(),
        };
        if (amended) {
          nt.ont_num = c.docNo('Original Note Number', g('Original Note Number'));
          nt.ont_dt = c.date('Original Note Date', g('Original Note Date'));
        }
        party.set(up(ntNum), nt);
      }
      c.diff(g('Applicable % of Tax Rate'));
      addItem(nt.items, c.rate('Rate', g('Rate')), c.money('Taxable Value', g('Taxable Value')), c.money('Cess Amount', g('Cess Amount'), false));
    });
    const out = [];
    let txP = 0; let valP = 0; let count = 0;
    parties.forEach((notes, ctin) => {
      const nt = [];
      notes.forEach((v) => {
        const inter = v.inv_typ !== 'R' || v.pos !== ownState;
        valP += v.valP; count += 1;
        nt.push({
          ntty: v.ntty,
          nt_num: v.nt_num,
          nt_dt: v.nt_dt || '',
          ...(amended ? { ont_num: v.ont_num, ont_dt: v.ont_dt || '' } : {}),
          val: rupees(v.valP),
          pos: v.pos,
          rchrg: v.rchrg,
          inv_typ: v.inv_typ,
          itms: [...v.items].map(([rt, a]) => {
            txP += a.txP;
            return { num: itmNum(rt), itm_det: v.inv_typ === 'SEWOP' ? { txval: rupees(a.txP), rt, iamt: 0, csamt: rupees(a.csP) } : det(a.txP, rt, a.csP, inter) };
          }),
        });
      });
      out.push({ ctin, nt });
    });
    if (out.length) { json[section] = out; totals[section] = { records: count, val: rupees(valP), txval: rupees(txP) }; }
  }
  buildCdnr('cdnr', 'cdnr', false);
  buildCdnr('cdnra', 'cdnra', true);

  /* ---- CDNUR / CDNURA (unregistered: B2CL or exports; IGST) ---- */
  function buildCdnur(sheet, section, amended) {
    const notes = new Map();
    rowsOf(sheet).forEach((g, i) => {
      const numH = amended ? 'Revised Note Number' : 'Note Number';
      const dtH = amended ? 'Revised Note Date' : 'Note Date';
      const ref = String(g(numH) || `row ${i + 1}`);
      const c = ctx(section, ref);
      const typ = up(g('UR Type'));
      if (!['B2CL', 'EXPWP', 'EXPWOP'].includes(typ)) add('error', section, ref, 'UR Type', `"${g('UR Type')}" is not a UR type.`, 'B2CL / EXPWP / EXPWOP');
      const ntNum = c.docNo(numH, g(numH));
      let nt = notes.get(up(ntNum));
      if (!nt) {
        nt = {
          typ: typ || 'B2CL',
          ntty: noteType(c, g('Note Type'), ref, section),
          nt_num: ntNum,
          nt_dt: c.date(dtH, g(dtH)),
          valP: c.money('Note Value', g('Note Value')),
          pos: typ === 'B2CL' ? (c.pos('Place Of Supply', g('Place Of Supply')) || '') : '',
          items: new Map(),
        };
        if (amended) {
          nt.ont_num = c.docNo('Original Note Number', g('Original Note Number'));
          nt.ont_dt = c.date('Original Note Date', g('Original Note Date'));
        }
        notes.set(up(ntNum), nt);
      }
      c.diff(g('Applicable % of Tax Rate'));
      addItem(nt.items, c.rate('Rate', g('Rate')), c.money('Taxable Value', g('Taxable Value')), c.money('Cess Amount', g('Cess Amount'), false));
    });
    const out = [];
    let txP = 0; let valP = 0;
    notes.forEach((v) => {
      valP += v.valP;
      out.push({
        typ: v.typ,
        ntty: v.ntty,
        nt_num: v.nt_num,
        nt_dt: v.nt_dt || '',
        ...(amended ? { ont_num: v.ont_num, ont_dt: v.ont_dt || '' } : {}),
        val: rupees(v.valP),
        ...(v.typ === 'B2CL' ? { pos: v.pos } : {}),
        itms: [...v.items].map(([rt, a]) => {
          txP += a.txP;
          const iamt = v.typ === 'EXPWOP' ? 0 : Math.round((a.txP * rt) / 100);
          return { num: itmNum(rt), itm_det: { txval: rupees(a.txP), rt, iamt: rupees(iamt), csamt: rupees(a.csP) } };
        }),
      });
    });
    if (out.length) { json[section] = out; totals[section] = { records: out.length, val: rupees(valP), txval: rupees(txP) }; }
  }
  buildCdnur('cdnur', 'cdnur', false);
  buildCdnur('cdnura', 'cdnura', true);

  /* ---- NIL (Nil rated / exempted / non-GST) ---- */
  {
    const NIL_TYPES = [
      ['inter-state supplies to registered persons', 'INTRB2B'],
      ['intra-state supplies to registered persons', 'INTRAB2B'],
      ['inter-state supplies to unregistered persons', 'INTRB2C'],
      ['intra-state supplies to unregistered persons', 'INTRAB2C'],
    ];
    const lines = new Map();
    rowsOf('exemp').forEach((g, i) => {
      const ref = String(g('Description') || `row ${i + 1}`);
      const c = ctx('nil', ref);
      const typ = (NIL_TYPES.find(([k]) => k === norm(g('Description'))) || [])[1];
      if (!typ) { add('error', 'nil', ref, 'Description', `"${g('Description')}" is not a nil-rated supply type.`, 'Inter/Intra-State supplies to registered/unregistered persons'); return; }
      const cur = lines.get(typ) || { nil: 0, expt: 0, ngsup: 0 };
      cur.nil += c.money('Nil Rated Supplies', g('Nil Rated Supplies'), false);
      cur.expt += c.money('Exempted', g('Exempted (other than nil rated/non GST supply )') || g('Exempted(other than nil rated/non GST supply)'), false);
      cur.ngsup += c.money('Non-GST Supplies', g('Non-GST supplies'), false);
      lines.set(typ, cur);
    });
    const inv = [];
    lines.forEach((l, typ) => {
      if (l.nil || l.expt || l.ngsup) inv.push({ sply_ty: typ, nil_amt: rupees(l.nil), expt_amt: rupees(l.expt), ngsup_amt: rupees(l.ngsup) });
    });
    if (inv.length) json.nil = { inv };
  }

  /* ---- HSN (B2B and B2C lists; tax amounts as the report gives them) ---- */
  {
    const hsn = {};
    [['hsn(b2b)', 'hsn_b2b'], ['hsn(b2c)', 'hsn_b2c']].forEach(([sheet, key]) => {
      const lines = new Map();
      rowsOf(sheet).forEach((g, i) => {
        const code = String(g('HSN') ?? '').trim();
        const ref = code || `row ${i + 1}`;
        const c = ctx(key, ref);
        if (!/^\d{4,8}$/.test(code)) add('error', key, ref, 'HSN', `HSN "${code}" is missing or not valid.`, '4 to 8 digit HSN code');
        const uqc = uqcCode(g('UQC'));
        if (!uqc) add('error', key, ref, 'UQC', `UQC "${g('UQC') ?? ''}" is not a GST unit.`, 'e.g. MTR, PCS, NOS');
        const rt = c.rate('Rate', g('Rate'));
        const k = [code, uqc, rt].join('|');
        const cur = lines.get(k) || { hsn_sc: code, desc: String(g('Description') ?? '').trim(), uqc: uqc || '', rt, qty: 0, txP: 0, iP: 0, cP: 0, sP: 0, csP: 0 };
        const q = num(g('Total Quantity'));
        if (Number.isNaN(q)) add('error', key, ref, 'Total Quantity', `"${g('Total Quantity')}" is not a number.`, 'quantity');
        else cur.qty += q;
        cur.txP += c.money('Taxable Value', g('Taxable Value'));
        cur.iP += c.money('Integrated Tax Amount', g('Integrated Tax Amount'), false);
        cur.cP += c.money('Central Tax Amount', g('Central Tax Amount'), false);
        cur.sP += c.money('State/UT Tax Amount', g('State/UT Tax Amount'), false);
        cur.csP += c.money('Cess Amount', g('Cess Amount'), false);
        if (!cur.desc && !blank(g('Description'))) cur.desc = String(g('Description')).trim();
        lines.set(k, cur);
      });
      const out = [];
      let txP = 0;
      [...lines.values()].forEach((l, i) => {
        txP += l.txP;
        out.push({
          num: i + 1,
          hsn_sc: l.hsn_sc,
          ...(l.desc ? { desc: l.desc } : {}),
          uqc: l.uqc,
          qty: qty2(l.qty),
          rt: l.rt,
          txval: rupees(l.txP),
          iamt: rupees(l.iP),
          samt: rupees(l.sP),
          camt: rupees(l.cP),
          csamt: rupees(l.csP),
        });
      });
      if (out.length) { hsn[key] = out; totals[key] = { records: out.length, txval: rupees(txP) }; }
    });
    if (Object.keys(hsn).length) json.hsn = hsn;
  }

  /* ---- DOCS (doc_issue: one entry per document type, one line per series) ---- */
  {
    const types = new Map();
    let empty = 0;
    rowsOf('docs').forEach((g, i) => {
      const from = String(g('Sr. No. From') ?? '').trim();
      const to = String(g('Sr. No. To') ?? '').trim();
      const total = num(g('Total Number'));
      const ref = from ? `${from} - ${to}` : `row ${i + 1}`;
      if (!from && !to && !total) { empty += 1; return; }
      const t = docType(g('Nature of Document'));
      if (!t) { add('error', 'doc_issue', ref, 'Nature of Document', `"${g('Nature of Document')}" is not a document type.`, DOC_TYPES.slice(0, 5).join(', ') + ', ...'); return; }
      const c = ctx('doc_issue', ref);
      c.docNo('Sr. No. From', from);
      c.docNo('Sr. No. To', to);
      const cancel = blank(g('Cancelled')) ? 0 : num(g('Cancelled'));
      if (!Number.isInteger(total) || total < 0) add('error', 'doc_issue', ref, 'Total Number', `"${g('Total Number')}" is not a whole number.`, 'count of documents');
      if (!Number.isInteger(cancel) || cancel < 0 || cancel > total) add('error', 'doc_issue', ref, 'Cancelled', `"${g('Cancelled')}" is not valid for ${total} document(s).`, 'whole number, not more than Total Number');
      const list = types.get(t.doc_num) || { ...t, docs: [] };
      if (list.docs.some((d) => up(d.from) === up(from))) {
        add('warning', 'doc_issue', ref, 'Sr. No. From', `Series starting ${from} is listed twice under ${t.doc_typ} (two locations use the same invoice numbers?).`);
      }
      list.docs.push({ num: list.docs.length + 1, from, to, totnum: total, cancel, net_issue: total - cancel });
      types.set(t.doc_num, list);
    });
    if (empty) add('info', 'doc_issue', '', '', `${empty} empty document row(s) (no serial numbers, total 0) left out.`);
    const docDet = [...types.values()].sort((a, b) => a.doc_num - b.doc_num);
    if (docDet.length) {
      json.doc_issue = { doc_det: docDet };
      totals.doc_issue = { series: docDet.reduce((s, d) => s + d.docs.length, 0), documents: docDet.reduce((s, d) => s + d.docs.reduce((x, y) => x + y.net_issue, 0), 0) };
    }
  }

  /* ---- reconciliation: HSN against the invoice sections ---- */
  const t = (k) => totals[k]?.txval || 0;
  const recon = (label, hsnKey, parts) => {
    if (!totals[hsnKey] && !parts.some((p) => totals[p])) return;
    const sec = parts.reduce((s, p) => s + t(p), 0);
    const diff = Math.abs(t(hsnKey) - sec);
    if (diff > 1) {
      add('warning', hsnKey, '', 'Taxable Value', `${label}: HSN taxable value ${t(hsnKey).toFixed(2)} differs from ${parts.join(' + ')} ${sec.toFixed(2)} by ${diff.toFixed(2)} (credit/debit notes or amendments can explain this; please check).`);
    }
  };
  recon('HSN B2B', 'hsn_b2b', ['b2b']);
  recon('HSN B2C', 'hsn_b2c', ['b2cs', 'b2cl']);

  const sectionsFilled = Object.keys(json).filter((k) => !['gstin', 'fp', 'version', 'hash'].includes(k));
  if (!sectionsFilled.length) add('warning', '', '', '', 'No data for this period: the JSON has no sections (nil return).');

  return { json, issues, totals };
}

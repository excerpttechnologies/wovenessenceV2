
// /* GSTR-1 EXCEL EXPORT (30-12-2026) - server only.

//    Turns the GST Summary page's report rows into the official
//    GSTR1_Excel_Workbook_Template_V2.2.xlsx (repo root), the file the GST
//    Returns Offline Tool V3.2.4 imports:
//      row 1 title, row 2 summary labels, row 3 summary totals (formulas),
//      row 4 column headers, row 5 onwards data.

//    Only the Excel file is affected. The report APIs, GST calculations and the
//    JSON export are untouched: rows arrive exactly as the report tabs show
//    them and are only re-formatted to the values the template's master sheet
//    allows (dates, Place of Supply, UQC, Y/N ...). Anything that cannot be
//    formatted is reported as an issue, never silently changed. */

// import fs from 'fs';
// import path from 'path';
// import { readZip, entryText, sheetPaths, splitSheet, rowValues, parseSharedStrings, fillWorkbook } from '@/lib/xlsxTemplate';

// export const TEMPLATE_FILE = 'GSTR1_Excel_Workbook_Template_V2.2.xlsx';

// /* ------------------------------------------------------ template info --- */

// let cache = null;

// function loadTemplate() {
//   if (cache) return cache;
//   const buffer = fs.readFileSync(path.join(process.cwd(), TEMPLATE_FILE));
//   const entries = readZip(buffer);
//   const byName = new Map(entries.map((e) => [e.name, e]));
//   const sst = byName.has('xl/sharedStrings.xml') ? parseSharedStrings(entryText(byName.get('xl/sharedStrings.xml'))) : [];
//   const sheets = new Map();
//   let master = null;
//   sheetPaths(entries).forEach((partPath, name) => {
//     const { rows } = splitSheet(entryText(byName.get(partPath)));
//     if (name === 'master') { master = rows; return; }
//     const header = rowValues(rows.get(4), sst);
//     const headers = [];
//     header.forEach((v, c) => { headers[c] = v == null ? '' : String(v); });
//     sheets.set(name, { headers: Array.from(headers, (h) => h || '') });
//   });

//   /* master sheet: row 1 = list names, rows 2+ = allowed values */
//   const lists = new Map();
//   if (master) {
//     const titles = rowValues(master.get(1), sst);
//     const sorted = [...master.keys()].filter((r) => r > 1).sort((a, b) => a - b);
//     titles.forEach((title, c) => {
//       const values = [];
//       sorted.forEach((r) => {
//         const v = rowValues(master.get(r), sst).get(c);
//         if (v !== null && v !== undefined && String(v).trim() !== '') values.push(String(v).trim());
//       });
//       lists.set(norm(title), values);
//     });
//   }
//   const list = (name) => lists.get(norm(name)) || [];
//   cache = {
//     buffer,
//     sheets,
//     pos: list('POS'),
//     uqc: list('UQC'),
//     rates: list('Tax Rate').map(Number),
//     invoiceTypes: [...new Set(list('Invoice Type'))],
//     documentNatures: list('Nature  of Document'),
//     supplyNatures: list('Nature of Supply'),
//     urTypes: list('UR Type'),
//     months: list('Month'),
//   };
//   return cache;
// }

// /* ------------------------------------------------------------ helpers --- */

// function norm(s) {
//   return String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
// }
// const blank = (v) => v === '' || v === null || v === undefined;
// const r2 = (n) => Math.round(Number(n) * 100) / 100;
// const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// const GSTIN_RX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
// const UIN_RX = /^[0-9]{4}[A-Z]{3}[0-9]{5}[UO]N[0-9A-Z]$/;
// const OTHER_ID_RX = /^[0-9]{2}[A-Z0-9]{13}$/; // NRTP / TDS / TCS ids
// const DOC_NO_RX = /^[A-Za-z0-9/-]{1,16}$/;

// /* any of 2026-12-05, 2026-12-05T18:30:00Z, 05-12-2026, 05/12/2026, 05-Dec-26, 05-Dec-2026 -> 05-Dec-2026 */
// export function gstDate(value) {
//   if (blank(value)) return '';
//   const s = String(value).trim();
//   let m = s.match(/^(\d{1,2})-([A-Za-z]{3})[A-Za-z]*-(\d{2}|\d{4})$/);
//   if (m) {
//     const mi = MONTHS.findIndex((x) => x.toLowerCase() === m[2].toLowerCase());
//     if (mi < 0) return null;
//     const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
//     return `${m[1].padStart(2, '0')}-${MONTHS[mi]}-${y}`;
//   }
//   m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
//   if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) return `${m[1].padStart(2, '0')}-${MONTHS[Number(m[2]) - 1]}-${m[3]}`;
//   m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
//   if (m) return `${m[3]}-${MONTHS[Number(m[2]) - 1]}-${m[1]}`;
//   const d = new Date(s);
//   if (Number.isNaN(d.getTime())) return null;
//   const ist = new Date(d.getTime() + 330 * 60000); // India time
//   return `${String(ist.getUTCDate()).padStart(2, '0')}-${MONTHS[ist.getUTCMonth()]}-${ist.getUTCFullYear()}`;
// }

// const letters = (s) => String(s).toUpperCase().replace(/&/g, ' AND ').replace(/[^A-Z]/g, '');

// function placeOfSupply(value, posList) {
//   if (blank(value)) return '';
//   const s = String(value).trim();
//   const exact = posList.find((p) => p === s);
//   if (exact) return exact;
//   const code = (s.match(/^(\d{1,2})\b/) || [])[1];
//   if (code) {
//     const byCode = posList.find((p) => p.startsWith(`${code.padStart(2, '0')}-`));
//     if (byCode) return byCode;
//   }
//   const name = letters(s.replace(/^\d+\s*-\s*/, ''));
//   return posList.find((p) => letters(p.replace(/^\d+-/, '')) === name) || null;
// }

// const UQC_ALIASES = {
//   MTRS: 'MTR', METER: 'MTR', METERS: 'MTR', METRE: 'MTR', METRES: 'MTR', MT: 'MTR', MTRS_: 'MTR',
//   PC: 'PCS', PIECE: 'PCS', PIECES: 'PCS', NO: 'NOS', NUMBER: 'NOS', NUMBERS: 'NOS', NUM: 'NOS',
//   KG: 'KGS', KGS_: 'KGS', KILOGRAM: 'KGS', KILOGRAMS: 'KGS', GM: 'GMS', GRAM: 'GMS', GRAMS: 'GMS',
//   SETS: 'SET', PAIR: 'PRS', PAIRS: 'PRS', BOXES: 'BOX', UNIT: 'UNT', UNITS: 'UNT', DOZEN: 'DOZ',
//   LTRS: 'LTR', LITRE: 'LTR', LITRES: 'LTR', ROLL: 'ROL', ROLLS: 'ROL', PACK: 'PAC', PACKS: 'PAC',
// };

// function uqc(value, uqcList) {
//   if (blank(value)) return '';
//   const s = String(value).trim().toUpperCase();
//   const exact = uqcList.find((u) => u.toUpperCase() === s);
//   if (exact) return exact;
//   const code = UQC_ALIASES[s] || s.split('-')[0].trim();
//   return uqcList.find((u) => u.split('-')[0] === code)
//     || uqcList.find((u) => u.split('-').slice(1).join('-').toUpperCase() === s)
//     || null;
// }

// const pick = (value, allowed) => {
//   if (blank(value)) return '';
//   const s = String(value).trim().toLowerCase();
//   return allowed.find((a) => a.toLowerCase() === s) || null;
// };

// /* ---------------------------------------------------- column handling --- */

// const NUMERIC = new Set([
//   'invoice value', 'rate', 'taxable value', 'cess amount', 'note value', 'total quantity', 'total value',
//   'integrated tax amount', 'central tax amount', 'state/ut tax amount', 'net value of supplies',
//   'integrated tax', 'central tax', 'state/ut tax', 'cess', 'revised net value of supplies',
//   'value of supplies made', 'total number', 'cancelled', 'gross advance received', 'gross advance adjusted',
//   'nil rated supplies', 'non-gst supplies', 'exempted(other than nil rated/non gst supply)',
// ]);

// /* columns that must be filled on every row, per sheet */
// const REQUIRED = {
//   'b2b,sez,de': ['GSTIN/UIN of Recipient', 'Invoice Number', 'Invoice date', 'Invoice Value', 'Place Of Supply', 'Reverse Charge', 'Invoice Type', 'Rate', 'Taxable Value'],
//   b2ba: ['GSTIN/UIN of Recipient', 'Original Invoice Number', 'Original Invoice date', 'Revised Invoice Number', 'Revised Invoice date', 'Invoice Value', 'Place Of Supply', 'Reverse Charge', 'Invoice Type', 'Rate', 'Taxable Value'],
//   b2cl: ['Invoice Number', 'Invoice date', 'Invoice Value', 'Place Of Supply', 'Rate', 'Taxable Value'],
//   b2cla: ['Original Invoice Number', 'Original Invoice date', 'Original Place Of Supply', 'Revised Invoice Number', 'Revised Invoice date', 'Invoice Value', 'Rate', 'Taxable Value'],
//   b2cs: ['Type', 'Place Of Supply', 'Rate', 'Taxable Value'],
//   b2csa: ['Financial Year', 'Original Month', 'Place Of Supply', 'Type', 'Rate', 'Taxable Value'],
//   cdnr: ['GSTIN/UIN of Recipient', 'Note Number', 'Note Date', 'Note Type', 'Place Of Supply', 'Reverse Charge', 'Note Supply Type', 'Note Value', 'Rate', 'Taxable Value'],
//   cdnra: ['GSTIN/UIN of Recipient', 'Original Note Number', 'Original Note Date', 'Revised Note Number', 'Revised Note Date', 'Note Type', 'Place Of Supply', 'Reverse Charge', 'Note Supply Type', 'Note Value', 'Rate', 'Taxable Value'],
//   cdnur: ['UR Type', 'Note Number', 'Note Date', 'Note Type', 'Note Value', 'Rate', 'Taxable Value'],
//   cdnura: ['UR Type', 'Original Note Number', 'Original Note Date', 'Revised Note Number', 'Revised Note Date', 'Note Type', 'Note Value', 'Rate', 'Taxable Value'],
//   'hsn(b2b)': ['HSN', 'UQC', 'Total Quantity', 'Total Value', 'Rate', 'Taxable Value'],
//   'hsn(b2c)': ['HSN', 'UQC', 'Total Quantity', 'Total Value', 'Rate', 'Taxable Value'],
//   docs: ['Nature of Document', 'Sr. No. From', 'Sr. No. To', 'Total Number'],
//   eco: ['Nature of Supply', 'GSTIN of E-Commerce Operator', 'Net value of supplies'],
//   ecoa: ['Nature of Supply', 'Financial Year', 'Original Month/Quarter', 'Original GSTIN of E-Commerce Operator', 'Revised GSTIN of E-Commerce Operator', 'Revised Net value of supplies'],
//   ecob2b: ['Supplier GSTIN/UIN', 'Recipient GSTIN/UIN', 'Document Number', 'Document Date', 'Value of supplies made', 'Place Of Supply', 'Rate', 'Taxable Value'],
//   ecourp2b: ['Recipient GSTIN/UIN', 'Document Number', 'Document Date', 'Value of supplies made', 'Place Of Supply', 'Rate', 'Taxable Value'],
//   ecob2c: ['Supplier GSTIN/UIN', 'Place Of Supply', 'Taxable Value', 'Rate'],
//   ecourp2c: ['Place Of Supply', 'Taxable Value', 'Rate'],
//   ecoab2b: ['Supplier GSTIN/UIN', 'Recipient GSTIN/UIN', 'Original Document Number', 'Original Document Date', 'Revised Document Number', 'Revised Document Date', 'Value of supplies made', 'Place Of Supply', 'Rate', 'Taxable Value'],
//   ecoab2c: ['Financial Year', 'Original Month', 'Supplier GSTIN/UIN', 'Place Of Supply', 'Rate', 'Taxable Value'],
//   ecoaurp2b: ['Recipient GSTIN/UIN', 'Original Document Number', 'Original Document Date', 'Revised Document Number', 'Revised Document Date', 'Value of supplies made', 'Place Of Supply', 'Rate', 'Taxable Value'],
//   ecoaurp2c: ['Financial Year', 'Original Month', 'Place Of Supply', 'Rate', 'Taxable Value'],
// };

// /* summary sheets: rows with the same key columns are added together
//    (several locations under one GSTIN, or the same HSN + UQC + rate twice) */
// const MERGE_KEYS = {
//   b2cs: ['Type', 'Place Of Supply', 'Applicable % of Tax Rate', 'Rate', 'E-Commerce GSTIN'],
//   b2csa: ['Financial Year', 'Original Month', 'Place Of Supply', 'Type', 'Applicable % of Tax Rate', 'Rate', 'E-Commerce GSTIN'],
//   'hsn(b2b)': ['HSN', 'UQC', 'Rate'],
//   'hsn(b2c)': ['HSN', 'UQC', 'Rate'],
//   eco: ['Nature of Supply', 'GSTIN of E-Commerce Operator', 'E-Commerce Operator Name'],
//   ecoa: ['Nature of Supply', 'Financial Year', 'Original Month/Quarter', 'Original GSTIN of E-Commerce Operator', 'Revised GSTIN of E-Commerce Operator', 'E-Commerce Operator Name'],
//   ecob2c: ['Supplier GSTIN/UIN', 'Supplier Name', 'Place Of Supply', 'Rate'],
//   ecourp2c: ['Place Of Supply', 'Rate'],
//   ecoab2c: ['Financial Year', 'Original Month', 'Supplier GSTIN/UIN', 'Supplier Name', 'Place Of Supply', 'Rate'],
//   ecoaurp2c: ['Financial Year', 'Original Month', 'Place Of Supply', 'Rate'],
// };

// /* ECO columns that name the operator / supplier - must not be our own GSTIN */
// const OWN_GSTIN_CHECK = {
//   eco: ['GSTIN of E-Commerce Operator'],
//   ecoa: ['Original GSTIN of E-Commerce Operator', 'Revised GSTIN of E-Commerce Operator'],
//   ecob2b: ['Supplier GSTIN/UIN'],
//   ecob2c: ['Supplier GSTIN/UIN'],
//   ecoab2b: ['Supplier GSTIN/UIN'],
//   ecoab2c: ['Supplier GSTIN/UIN'],
// };

// function formatCell(header, value, t) {
//   const h = norm(header);
//   if (blank(value)) return { value: '' };
//   if (h === 'applicable % of tax rate') {
//     // blank for normal supplies; only the 65% differential rate is reported
//     return { value: Number(value) === 65 ? 65 : '' };
//   }
//   if (NUMERIC.has(h)) {
//     const n = Number(String(value).replace(/,/g, ''));
//     if (!Number.isFinite(n)) return { value: String(value), error: 'is not a number' };
//     return { value: h === 'total number' || h === 'cancelled' ? Math.round(n) : r2(n) };
//   }
//   if (h.includes('date')) {
//     const d = gstDate(value);
//     return d === null ? { value: String(value), error: 'is not a valid date (DD-MMM-YYYY)' } : { value: d };
//   }
//   if (h.includes('place of supply')) {
//     const p = placeOfSupply(value, t.pos);
//     return p === null ? { value: String(value), error: 'is not in the Place of Supply list' } : { value: p };
//   }
//   if (h === 'reverse charge') {
//     const s = String(value).trim().toUpperCase();
//     const v = s === 'YES' || s === 'Y' ? 'Y' : s === 'NO' || s === 'N' ? 'N' : null;
//     return v === null ? { value: s, error: 'must be Y or N' } : { value: v };
//   }
//   if (h === 'uqc') {
//     const u = uqc(value, t.uqc);
//     return u === null ? { value: String(value), error: 'is not in the UQC list' } : { value: u };
//   }
//   if (h === 'invoice type' || h === 'note supply type') {
//     const v = pick(value, t.invoiceTypes);
//     return v === null ? { value: String(value), error: 'is not an allowed invoice type' } : { value: v };
//   }
//   if (h === 'note type') {
//     const s = String(value).trim().toUpperCase();
//     const v = s.startsWith('C') ? 'C' : s.startsWith('D') ? 'D' : null;
//     return v === null ? { value: s, error: 'must be C or D' } : { value: v };
//   }
//   if (h === 'ur type') {
//     const v = pick(value, t.urTypes);
//     return v === null ? { value: String(value), error: 'must be B2CL, EXPWP or EXPWOP' } : { value: v };
//   }
//   if (h === 'type') {
//     const s = String(value).trim().toUpperCase();
//     return s === 'OE' || s === 'E' ? { value: s } : { value: s, error: 'must be OE or E' };
//   }
//   if (h === 'nature of document') {
//     const v = pick(value, t.documentNatures);
//     return v === null ? { value: String(value), error: 'is not an allowed document nature' } : { value: v };
//   }
//   if (h === 'nature of supply') {
//     const v = pick(value, t.supplyNatures);
//     return v === null ? { value: String(value), error: 'is not an allowed nature of supply' } : { value: v };
//   }
//   if (h === 'original month' || h === 'original month/quarter') {
//     const s = String(value).trim();
//     const n = Number(s);
//     if (Number.isInteger(n) && n >= 1 && n <= 12) return { value: t.months[n - 1] || s.toUpperCase() };
//     const v = t.months.find((mo) => mo.startsWith(s.slice(0, 3).toUpperCase()));
//     return v ? { value: v } : { value: s, error: 'is not a month name' };
//   }
//   if (h.includes('gstin')) {
//     const s = String(value).trim().toUpperCase();
//     const ok = GSTIN_RX.test(s) || UIN_RX.test(s) || OTHER_ID_RX.test(s);
//     return ok ? { value: s } : { value: s, error: 'is not a valid 15-character GSTIN/UIN' };
//   }
//   if (h === 'hsn') {
//     const s = String(value).trim();
//     return /^\d{4,8}$/.test(s) ? { value: s } : { value: s, error: 'must be a 4 to 8 digit HSN code' };
//   }
//   if (/number|sr\. no\./.test(h)) {
//     const s = String(value).trim();
//     return DOC_NO_RX.test(s) ? { value: s } : { value: s, error: 'may only have letters, digits, / and -, up to 16 characters' };
//   }
//   return { value: typeof value === 'string' ? value.trim() : value };
// }

// /* --------------------------------------------------------------- build --- */

// /* input.sheets: [{ sheet, headers, rows: [[cells]] }]  (rows from several
//    locations of the same GSTIN may be concatenated)
//    returns { issues: [{level,sheet,row,column,message}], buffer? } */
// export function buildGstr1({ gstin, sheets, withFile = true }) {
//   const t = loadTemplate();
//   const issues = [];
//   const add = (level, sheet, row, column, message) => issues.push({ level, sheet, row, column, message });
//   const own = String(gstin || '').trim().toUpperCase();
//   if (!own) add('error', '', '', '', 'This location has no GSTIN. Add it in Company Locations (or the business) before filing.');
//   const out = {};

//   sheets.forEach(({ sheet, headers = [], rows = [] }) => {
//     const info = t.sheets.get(sheet);
//     if (!info) { add('error', sheet, '', '', 'There is no sheet with this name in the official template.'); return; }
//     const target = info.headers;
//     const from = headers.map(norm);
//     const indexOf = target.map((h) => from.indexOf(norm(h)));
//     target.forEach((h, c) => { if (h && indexOf[c] < 0 && rows.length) add('error', sheet, 4, h, 'Column is missing from the export.'); });

//     /* 1. re-format each cell to the template's allowed values */
//     let data = rows.map((cells, i) => {
//       const line = target.map((h, c) => {
//         const raw = indexOf[c] >= 0 ? cells[indexOf[c]] : '';
//         const f = formatCell(h, raw, t);
//         if (f.error) add('error', sheet, `source row ${i + 1}`, h, `"${raw}" ${f.error}.`);
//         return f.value;
//       });
//       return line;
//     }).filter((line) => line.some((v) => !blank(v)));

//     /* docs: a location with no documents gives a row with no serial numbers
//        and a count of 0 - not a document series, so it is not exported */
//     if (sheet === 'docs') {
//       const col = (name) => target.findIndex((h) => norm(h) === norm(name));
//       const [fromC, toC, totalC] = [col('Sr. No. From'), col('Sr. No. To'), col('Total Number')];
//       const before = data.length;
//       data = data.filter((line) => !(blank(line[fromC]) && blank(line[toC]) && !Number(line[totalC])));
//       if (data.length < before) add('info', sheet, '', '', `${before - data.length} empty document row(s) (no serial numbers, total 0) left out.`);
//       /* the same series starting twice under one GSTIN = repeated invoice numbers (reported, not changed) */
//       const natureC = col('Nature of Document');
//       const starts = new Map();
//       data.forEach((line, i) => {
//         const key = `${String(line[natureC]).toUpperCase()}|${String(line[fromC]).toUpperCase()}`;
//         if (starts.has(key)) {
//           add('warning', sheet, 5 + i, 'Sr. No. From', `"${line[fromC]}" is also the first number of row ${5 + starts.get(key)}: two locations under this GSTIN use the same document numbers. Invoice numbers must be unique per GSTIN in a financial year.`);
//         } else starts.set(key, i);
//       });
//       data.forEach((line, i) => {
//         const a = String(line[fromC]).replace(/\d+/g, '#').toUpperCase();
//         const b = String(line[toC]).replace(/\d+/g, '#').toUpperCase();
//         if (!blank(line[fromC]) && !blank(line[toC]) && a !== b) {
//           add('warning', sheet, 5 + i, 'Sr. No. To', `"${line[fromC]}" to "${line[toC]}" mixes two numbering series - each series should be its own row.`);
//         }
//       });
//     }

//     /* 2. merge summary rows / drop exact duplicate rows (reported) */
//     const keys = MERGE_KEYS[sheet];
//     if (keys) {
//       const keyIdx = keys.map((k) => target.findIndex((h) => norm(h) === norm(k))).filter((i) => i >= 0);
//       const merged = new Map();
//       data.forEach((line) => {
//         const key = keyIdx.map((i) => String(line[i]).toUpperCase()).join('|');
//         const prev = merged.get(key);
//         if (!prev) { merged.set(key, [...line]); return; }
//         target.forEach((h, c) => {
//           if (keyIdx.includes(c)) return;
//           if (NUMERIC.has(norm(h)) && norm(h) !== 'applicable % of tax rate') {
//             if (blank(prev[c]) && blank(line[c])) return;
//             prev[c] = r2(Number(prev[c] || 0) + Number(line[c] || 0));
//           } else if (blank(prev[c])) prev[c] = line[c];
//         });
//       });
//       if (merged.size < data.length) {
//         add('info', sheet, '', keys.join(' + '), `${data.length - merged.size} row(s) with the same ${keys.join(' + ')} were added together (one row each, as the tool requires).`);
//       }
//       data = [...merged.values()];
//     } else {
//       const seen = new Set();
//       const unique = [];
//       data.forEach((line, i) => {
//         const k = JSON.stringify(line);
//         if (seen.has(k)) { add('warning', sheet, `source row ${i + 1}`, '', 'Exact duplicate row - exported once.'); return; }
//         seen.add(k);
//         unique.push(line);
//       });
//       data = unique;
//     }

//     /* 3. required columns and own-GSTIN check, on the final rows */
//     const req = (REQUIRED[sheet] || []).map((k) => target.findIndex((h) => norm(h) === norm(k))).filter((i) => i >= 0);
//     const ownCols = (OWN_GSTIN_CHECK[sheet] || []).map((k) => target.findIndex((h) => norm(h) === norm(k))).filter((i) => i >= 0);
//     data.forEach((line, i) => {
//       req.forEach((c) => { if (blank(line[c])) add('error', sheet, 5 + i, target[c], 'Required value is empty.'); });
//       ownCols.forEach((c) => {
//         if (own && String(line[c]).toUpperCase() === own) {
//           add('warning', sheet, 5 + i, target[c], 'This is your own GSTIN. This table is for supplies made through another e-commerce operator; the tool may reject it. (Exported as the report shows it.)');
//         }
//       });
//       const rateCol = target.findIndex((h) => norm(h) === 'rate');
//       if (rateCol >= 0 && !blank(line[rateCol]) && !t.rates.includes(Number(line[rateCol]))) {
//         add('error', sheet, 5 + i, 'Rate', `${line[rateCol]} is not a GST rate the tool allows.`);
//       }
//     });

//     out[sheet] = data;
//   });

//   if (!withFile) return { issues };
//   return { issues, buffer: fillWorkbook(t.buffer, out) };
// }

// export function gstr1FileName(gstin, toDate) {
//   const d = new Date(`${String(toDate).slice(0, 10)}T00:00:00`);
//   const period = Number.isNaN(d.getTime()) ? 'period' : `${String(d.getMonth() + 1).padStart(2, '0')}${d.getFullYear()}`;
//   return `GSTR1_${String(gstin || 'NO-GSTIN').toUpperCase()}_${period}.xlsx`;
// }





/* GSTR-1 EXCEL EXPORT (30-12-2026) - server only.

   Turns the GST Summary page's report rows into the official
   GSTR1_Excel_Workbook_Template_V2.2.xlsx (repo root), the file the GST
   Returns Offline Tool V3.2.4 imports:
     row 1 title, row 2 summary labels, row 3 summary totals (formulas),
     row 4 column headers, row 5 onwards data.

   Only the Excel file is affected. The report APIs, GST calculations and the
   JSON export are untouched: rows arrive exactly as the report tabs show
   them and are only re-formatted to the values the template's master sheet
   allows (dates, Place of Supply, UQC, Y/N ...). Anything that cannot be
   formatted is reported as an issue, never silently changed. */

import fs from 'fs';
import path from 'path';
import { readZip, entryText, sheetPaths, splitSheet, rowValues, parseSharedStrings, fillWorkbook } from '@/lib/xlsxTemplate';

export const TEMPLATE_FILE = 'GSTR1_Excel_Workbook_Template_V2.2.xlsx';

/* ------------------------------------------------------ template info --- */

let cache = null;

function loadTemplate() {
  if (cache) return cache;
  const buffer = fs.readFileSync(path.join(process.cwd(), TEMPLATE_FILE));
  const entries = readZip(buffer);
  const byName = new Map(entries.map((e) => [e.name, e]));
  const sst = byName.has('xl/sharedStrings.xml') ? parseSharedStrings(entryText(byName.get('xl/sharedStrings.xml'))) : [];
  const sheets = new Map();
  let master = null;
  sheetPaths(entries).forEach((partPath, name) => {
    const { rows } = splitSheet(entryText(byName.get(partPath)));
    if (name === 'master') { master = rows; return; }
    const header = rowValues(rows.get(4), sst);
    const headers = [];
    header.forEach((v, c) => { headers[c] = v == null ? '' : String(v); });
    sheets.set(name, { headers: Array.from(headers, (h) => h || '') });
  });

  /* master sheet: row 1 = list names, rows 2+ = allowed values */
  const lists = new Map();
  if (master) {
    const titles = rowValues(master.get(1), sst);
    const sorted = [...master.keys()].filter((r) => r > 1).sort((a, b) => a - b);
    titles.forEach((title, c) => {
      const values = [];
      sorted.forEach((r) => {
        const v = rowValues(master.get(r), sst).get(c);
        if (v !== null && v !== undefined && String(v).trim() !== '') values.push(String(v).trim());
      });
      lists.set(norm(title), values);
    });
  }
  const list = (name) => lists.get(norm(name)) || [];
  cache = {
    buffer,
    sheets,
    pos: list('POS'),
    uqc: list('UQC'),
    rates: list('Tax Rate').map(Number),
    invoiceTypes: [...new Set(list('Invoice Type'))],
    documentNatures: list('Nature  of Document'),
    supplyNatures: list('Nature of Supply'),
    urTypes: list('UR Type'),
    months: list('Month'),
  };
  return cache;
}

/* ------------------------------------------------------------ helpers --- */

function norm(s) {
  return String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
}
const blank = (v) => v === '' || v === null || v === undefined;
const r2 = (n) => Math.round(Number(n) * 100) / 100;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const GSTIN_RX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const UIN_RX = /^[0-9]{4}[A-Z]{3}[0-9]{5}[UO]N[0-9A-Z]$/;
const OTHER_ID_RX = /^[0-9]{2}[A-Z0-9]{13}$/; // NRTP / TDS / TCS ids
const DOC_NO_RX = /^[A-Za-z0-9/-]{1,16}$/;

/* any of 2026-12-05, 2026-12-05T18:30:00Z, 05-12-2026, 05/12/2026, 05-Dec-26, 05-Dec-2026 -> 05-Dec-2026 */
export function gstDate(value) {
  if (blank(value)) return '';
  const s = String(value).trim();
  let m = s.match(/^(\d{1,2})-([A-Za-z]{3})[A-Za-z]*-(\d{2}|\d{4})$/);
  if (m) {
    const mi = MONTHS.findIndex((x) => x.toLowerCase() === m[2].toLowerCase());
    if (mi < 0) return null;
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return `${m[1].padStart(2, '0')}-${MONTHS[mi]}-${y}`;
  }
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) return `${m[1].padStart(2, '0')}-${MONTHS[Number(m[2]) - 1]}-${m[3]}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[3]}-${MONTHS[Number(m[2]) - 1]}-${m[1]}`;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  const ist = new Date(d.getTime() + 330 * 60000); // India time
  return `${String(ist.getUTCDate()).padStart(2, '0')}-${MONTHS[ist.getUTCMonth()]}-${ist.getUTCFullYear()}`;
}

const letters = (s) => String(s).toUpperCase().replace(/&/g, ' AND ').replace(/[^A-Z]/g, '');

function placeOfSupply(value, posList) {
  if (blank(value)) return '';
  const s = String(value).trim();
  const exact = posList.find((p) => p === s);
  if (exact) return exact;
  const code = (s.match(/^(\d{1,2})\b/) || [])[1];
  if (code) {
    const byCode = posList.find((p) => p.startsWith(`${code.padStart(2, '0')}-`));
    if (byCode) return byCode;
  }
  const name = letters(s.replace(/^\d+\s*-\s*/, ''));
  return posList.find((p) => letters(p.replace(/^\d+-/, '')) === name) || null;
}

const UQC_ALIASES = {
  MTRS: 'MTR', METER: 'MTR', METERS: 'MTR', METRE: 'MTR', METRES: 'MTR', MT: 'MTR', MTRS_: 'MTR',
  PC: 'PCS', PIECE: 'PCS', PIECES: 'PCS', NO: 'NOS', NUMBER: 'NOS', NUMBERS: 'NOS', NUM: 'NOS',
  KG: 'KGS', KGS_: 'KGS', KILOGRAM: 'KGS', KILOGRAMS: 'KGS', GM: 'GMS', GRAM: 'GMS', GRAMS: 'GMS',
  SETS: 'SET', PAIR: 'PRS', PAIRS: 'PRS', BOXES: 'BOX', UNIT: 'UNT', UNITS: 'UNT', DOZEN: 'DOZ',
  LTRS: 'LTR', LITRE: 'LTR', LITRES: 'LTR', ROLL: 'ROL', ROLLS: 'ROL', PACK: 'PAC', PACKS: 'PAC',
};

function uqc(value, uqcList) {
  if (blank(value)) return '';
  const s = String(value).trim().toUpperCase();
  const exact = uqcList.find((u) => u.toUpperCase() === s);
  if (exact) return exact;
  const code = UQC_ALIASES[s] || s.split('-')[0].trim();
  return uqcList.find((u) => u.split('-')[0] === code)
    || uqcList.find((u) => u.split('-').slice(1).join('-').toUpperCase() === s)
    || null;
}

const pick = (value, allowed) => {
  if (blank(value)) return '';
  const s = String(value).trim().toLowerCase();
  return allowed.find((a) => a.toLowerCase() === s) || null;
};

/* ---------------------------------------------------- column handling --- */

const NUMERIC = new Set([
  'invoice value', 'rate', 'taxable value', 'cess amount', 'note value', 'total quantity', 'total value',
  'integrated tax amount', 'central tax amount', 'state/ut tax amount', 'net value of supplies',
  'integrated tax', 'central tax', 'state/ut tax', 'cess', 'revised net value of supplies',
  'value of supplies made', 'total number', 'cancelled', 'gross advance received', 'gross advance adjusted',
  'nil rated supplies', 'non-gst supplies', 'exempted(other than nil rated/non gst supply)',
]);

/* columns that must be filled on every row, per sheet */
const REQUIRED = {
  'b2b,sez,de': ['GSTIN/UIN of Recipient', 'Invoice Number', 'Invoice date', 'Invoice Value', 'Place Of Supply', 'Reverse Charge', 'Invoice Type', 'Rate', 'Taxable Value'],
  b2ba: ['GSTIN/UIN of Recipient', 'Original Invoice Number', 'Original Invoice date', 'Revised Invoice Number', 'Revised Invoice date', 'Invoice Value', 'Place Of Supply', 'Reverse Charge', 'Invoice Type', 'Rate', 'Taxable Value'],
  b2cl: ['Invoice Number', 'Invoice date', 'Invoice Value', 'Place Of Supply', 'Rate', 'Taxable Value'],
  b2cla: ['Original Invoice Number', 'Original Invoice date', 'Original Place Of Supply', 'Revised Invoice Number', 'Revised Invoice date', 'Invoice Value', 'Rate', 'Taxable Value'],
  b2cs: ['Type', 'Place Of Supply', 'Rate', 'Taxable Value'],
  b2csa: ['Financial Year', 'Original Month', 'Place Of Supply', 'Type', 'Rate', 'Taxable Value'],
  cdnr: ['GSTIN/UIN of Recipient', 'Note Number', 'Note Date', 'Note Type', 'Place Of Supply', 'Reverse Charge', 'Note Supply Type', 'Note Value', 'Rate', 'Taxable Value'],
  cdnra: ['GSTIN/UIN of Recipient', 'Original Note Number', 'Original Note Date', 'Revised Note Number', 'Revised Note Date', 'Note Type', 'Place Of Supply', 'Reverse Charge', 'Note Supply Type', 'Note Value', 'Rate', 'Taxable Value'],
  cdnur: ['UR Type', 'Note Number', 'Note Date', 'Note Type', 'Note Value', 'Rate', 'Taxable Value'],
  cdnura: ['UR Type', 'Original Note Number', 'Original Note Date', 'Revised Note Number', 'Revised Note Date', 'Note Type', 'Note Value', 'Rate', 'Taxable Value'],
  'hsn(b2b)': ['HSN', 'UQC', 'Total Quantity', 'Total Value', 'Rate', 'Taxable Value'],
  'hsn(b2c)': ['HSN', 'UQC', 'Total Quantity', 'Total Value', 'Rate', 'Taxable Value'],
  docs: ['Nature of Document', 'Sr. No. From', 'Sr. No. To', 'Total Number'],
  eco: ['Nature of Supply', 'GSTIN of E-Commerce Operator', 'Net value of supplies'],
  ecoa: ['Nature of Supply', 'Financial Year', 'Original Month/Quarter', 'Original GSTIN of E-Commerce Operator', 'Revised GSTIN of E-Commerce Operator', 'Revised Net value of supplies'],
  ecob2b: ['Supplier GSTIN/UIN', 'Recipient GSTIN/UIN', 'Document Number', 'Document Date', 'Value of supplies made', 'Place Of Supply', 'Rate', 'Taxable Value'],
  ecourp2b: ['Recipient GSTIN/UIN', 'Document Number', 'Document Date', 'Value of supplies made', 'Place Of Supply', 'Rate', 'Taxable Value'],
  ecob2c: ['Supplier GSTIN/UIN', 'Place Of Supply', 'Taxable Value', 'Rate'],
  ecourp2c: ['Place Of Supply', 'Taxable Value', 'Rate'],
  ecoab2b: ['Supplier GSTIN/UIN', 'Recipient GSTIN/UIN', 'Original Document Number', 'Original Document Date', 'Revised Document Number', 'Revised Document Date', 'Value of supplies made', 'Place Of Supply', 'Rate', 'Taxable Value'],
  ecoab2c: ['Financial Year', 'Original Month', 'Supplier GSTIN/UIN', 'Place Of Supply', 'Rate', 'Taxable Value'],
  ecoaurp2b: ['Recipient GSTIN/UIN', 'Original Document Number', 'Original Document Date', 'Revised Document Number', 'Revised Document Date', 'Value of supplies made', 'Place Of Supply', 'Rate', 'Taxable Value'],
  ecoaurp2c: ['Financial Year', 'Original Month', 'Place Of Supply', 'Rate', 'Taxable Value'],
};

/* summary sheets: rows with the same key columns are added together
   (several locations under one GSTIN, or the same HSN + UQC + rate twice) */
const MERGE_KEYS = {
  b2cs: ['Type', 'Place Of Supply', 'Applicable % of Tax Rate', 'Rate', 'E-Commerce GSTIN'],
  b2csa: ['Financial Year', 'Original Month', 'Place Of Supply', 'Type', 'Applicable % of Tax Rate', 'Rate', 'E-Commerce GSTIN'],
  'hsn(b2b)': ['HSN', 'UQC', 'Rate'],
  'hsn(b2c)': ['HSN', 'UQC', 'Rate'],
  eco: ['Nature of Supply', 'GSTIN of E-Commerce Operator', 'E-Commerce Operator Name'],
  ecoa: ['Nature of Supply', 'Financial Year', 'Original Month/Quarter', 'Original GSTIN of E-Commerce Operator', 'Revised GSTIN of E-Commerce Operator', 'E-Commerce Operator Name'],
  ecob2c: ['Supplier GSTIN/UIN', 'Supplier Name', 'Place Of Supply', 'Rate'],
  ecourp2c: ['Place Of Supply', 'Rate'],
  ecoab2c: ['Financial Year', 'Original Month', 'Supplier GSTIN/UIN', 'Supplier Name', 'Place Of Supply', 'Rate'],
  ecoaurp2c: ['Financial Year', 'Original Month', 'Place Of Supply', 'Rate'],
};

/* ECO columns that name the operator / supplier - must not be our own GSTIN */
const OWN_GSTIN_CHECK = {
  eco: ['GSTIN of E-Commerce Operator'],
  ecoa: ['Original GSTIN of E-Commerce Operator', 'Revised GSTIN of E-Commerce Operator'],
  ecob2b: ['Supplier GSTIN/UIN'],
  ecob2c: ['Supplier GSTIN/UIN'],
  ecoab2b: ['Supplier GSTIN/UIN'],
  ecoab2c: ['Supplier GSTIN/UIN'],
};

function formatCell(header, value, t) {
  const h = norm(header);
  if (blank(value)) return { value: '' };
  if (h === 'applicable % of tax rate') {
    // blank for normal supplies; only the 65% differential rate is reported
    return { value: Number(value) === 65 ? 65 : '' };
  }
  if (NUMERIC.has(h)) {
    const n = Number(String(value).replace(/,/g, ''));
    if (!Number.isFinite(n)) return { value: String(value), error: 'is not a number' };
    return { value: h === 'total number' || h === 'cancelled' ? Math.round(n) : r2(n) };
  }
  if (h.includes('date')) {
    const d = gstDate(value);
    return d === null ? { value: String(value), error: 'is not a valid date (DD-MMM-YYYY)' } : { value: d };
  }
  if (h.includes('place of supply')) {
    const p = placeOfSupply(value, t.pos);
    return p === null ? { value: String(value), error: 'is not in the Place of Supply list' } : { value: p };
  }
  if (h === 'reverse charge') {
    const s = String(value).trim().toUpperCase();
    const v = s === 'YES' || s === 'Y' ? 'Y' : s === 'NO' || s === 'N' ? 'N' : null;
    return v === null ? { value: s, error: 'must be Y or N' } : { value: v };
  }
  if (h === 'uqc') {
    const u = uqc(value, t.uqc);
    return u === null ? { value: String(value), error: 'is not in the UQC list' } : { value: u };
  }
  if (h === 'invoice type' || h === 'note supply type') {
    const v = pick(value, t.invoiceTypes);
    return v === null ? { value: String(value), error: 'is not an allowed invoice type' } : { value: v };
  }
  if (h === 'note type') {
    const s = String(value).trim().toUpperCase();
    const v = s.startsWith('C') ? 'C' : s.startsWith('D') ? 'D' : null;
    return v === null ? { value: s, error: 'must be C or D' } : { value: v };
  }
  if (h === 'ur type') {
    const v = pick(value, t.urTypes);
    return v === null ? { value: String(value), error: 'must be B2CL, EXPWP or EXPWOP' } : { value: v };
  }
  if (h === 'type') {
    const s = String(value).trim().toUpperCase();
    return s === 'OE' || s === 'E' ? { value: s } : { value: s, error: 'must be OE or E' };
  }
  if (h === 'nature of document') {
    const v = pick(value, t.documentNatures);
    return v === null ? { value: String(value), error: 'is not an allowed document nature' } : { value: v };
  }
  if (h === 'nature of supply') {
    const v = pick(value, t.supplyNatures);
    return v === null ? { value: String(value), error: 'is not an allowed nature of supply' } : { value: v };
  }
  if (h === 'original month' || h === 'original month/quarter') {
    const s = String(value).trim();
    const n = Number(s);
    if (Number.isInteger(n) && n >= 1 && n <= 12) return { value: t.months[n - 1] || s.toUpperCase() };
    const v = t.months.find((mo) => mo.startsWith(s.slice(0, 3).toUpperCase()));
    return v ? { value: v } : { value: s, error: 'is not a month name' };
  }
  if (h.includes('gstin')) {
    const s = String(value).trim().toUpperCase();
    const ok = GSTIN_RX.test(s) || UIN_RX.test(s) || OTHER_ID_RX.test(s);
    return ok ? { value: s } : { value: s, error: 'is not a valid 15-character GSTIN/UIN' };
  }
  if (h === 'hsn') {
    const s = String(value).trim();
    return /^\d{4,8}$/.test(s) ? { value: s } : { value: s, error: 'must be a 4 to 8 digit HSN code' };
  }
  if (/number|sr\. no\./.test(h)) {
    const s = String(value).trim();
    return DOC_NO_RX.test(s) ? { value: s } : { value: s, error: 'may only have letters, digits, / and -, up to 16 characters' };
  }
  return { value: typeof value === 'string' ? value.trim() : value };
}

/* --------------------------------------------------------------- build --- */

/* input.sheets: [{ sheet, headers, rows: [[cells]] }]  (rows from several
   locations of the same GSTIN may be concatenated)
   returns { issues: [{level,sheet,row,column,message}], buffer? } */
// export function buildGstr1({ gstin, sheets, withFile = true }) {
/* extraSheets (01-01-2027): POS / ECOM / WSP sheets added after the template's
   sheets - no template checks, see fillWorkbook. */
export function buildGstr1({ gstin, sheets, withFile = true, extraSheets = [] }) {
  const t = loadTemplate();
  const issues = [];
  const add = (level, sheet, row, column, message) => issues.push({ level, sheet, row, column, message });
  const own = String(gstin || '').trim().toUpperCase();
  if (!own) add('error', '', '', '', 'This location has no GSTIN. Add it in Company Locations (or the business) before filing.');
  const out = {};

  sheets.forEach(({ sheet, headers = [], rows = [] }) => {
    const info = t.sheets.get(sheet);
    if (!info) { add('error', sheet, '', '', 'There is no sheet with this name in the official template.'); return; }
    const target = info.headers;
    const from = headers.map(norm);
    const indexOf = target.map((h) => from.indexOf(norm(h)));
    target.forEach((h, c) => { if (h && indexOf[c] < 0 && rows.length) add('error', sheet, 4, h, 'Column is missing from the export.'); });

    /* 1. re-format each cell to the template's allowed values */
    let data = rows.map((cells, i) => {
      const line = target.map((h, c) => {
        const raw = indexOf[c] >= 0 ? cells[indexOf[c]] : '';
        const f = formatCell(h, raw, t);
        if (f.error) add('error', sheet, `source row ${i + 1}`, h, `"${raw}" ${f.error}.`);
        return f.value;
      });
      return line;
    }).filter((line) => line.some((v) => !blank(v)));

    /* docs: a location with no documents gives a row with no serial numbers
       and a count of 0 - not a document series, so it is not exported */
    if (sheet === 'docs') {
      const col = (name) => target.findIndex((h) => norm(h) === norm(name));
      const [fromC, toC, totalC] = [col('Sr. No. From'), col('Sr. No. To'), col('Total Number')];
      const before = data.length;
      data = data.filter((line) => !(blank(line[fromC]) && blank(line[toC]) && !Number(line[totalC])));
      if (data.length < before) add('info', sheet, '', '', `${before - data.length} empty document row(s) (no serial numbers, total 0) left out.`);
      /* the same series starting twice under one GSTIN = repeated invoice numbers (reported, not changed) */
      const natureC = col('Nature of Document');
      const starts = new Map();
      data.forEach((line, i) => {
        const key = `${String(line[natureC]).toUpperCase()}|${String(line[fromC]).toUpperCase()}`;
        if (starts.has(key)) {
          add('warning', sheet, 5 + i, 'Sr. No. From', `"${line[fromC]}" is also the first number of row ${5 + starts.get(key)}: two locations under this GSTIN use the same document numbers. Invoice numbers must be unique per GSTIN in a financial year.`);
        } else starts.set(key, i);
      });
      data.forEach((line, i) => {
        const a = String(line[fromC]).replace(/\d+/g, '#').toUpperCase();
        const b = String(line[toC]).replace(/\d+/g, '#').toUpperCase();
        if (!blank(line[fromC]) && !blank(line[toC]) && a !== b) {
          add('warning', sheet, 5 + i, 'Sr. No. To', `"${line[fromC]}" to "${line[toC]}" mixes two numbering series - each series should be its own row.`);
        }
      });
    }

    /* 2. merge summary rows / drop exact duplicate rows (reported) */
    const keys = MERGE_KEYS[sheet];
    if (keys) {
      const keyIdx = keys.map((k) => target.findIndex((h) => norm(h) === norm(k))).filter((i) => i >= 0);
      const merged = new Map();
      data.forEach((line) => {
        const key = keyIdx.map((i) => String(line[i]).toUpperCase()).join('|');
        const prev = merged.get(key);
        if (!prev) { merged.set(key, [...line]); return; }
        target.forEach((h, c) => {
          if (keyIdx.includes(c)) return;
          if (NUMERIC.has(norm(h)) && norm(h) !== 'applicable % of tax rate') {
            if (blank(prev[c]) && blank(line[c])) return;
            prev[c] = r2(Number(prev[c] || 0) + Number(line[c] || 0));
          } else if (blank(prev[c])) prev[c] = line[c];
        });
      });
      if (merged.size < data.length) {
        add('info', sheet, '', keys.join(' + '), `${data.length - merged.size} row(s) with the same ${keys.join(' + ')} were added together (one row each, as the tool requires).`);
      }
      data = [...merged.values()];
    } else {
      const seen = new Set();
      const unique = [];
      data.forEach((line, i) => {
        const k = JSON.stringify(line);
        if (seen.has(k)) { add('warning', sheet, `source row ${i + 1}`, '', 'Exact duplicate row - exported once.'); return; }
        seen.add(k);
        unique.push(line);
      });
      data = unique;
    }

    /* 3. required columns and own-GSTIN check, on the final rows */
    const req = (REQUIRED[sheet] || []).map((k) => target.findIndex((h) => norm(h) === norm(k))).filter((i) => i >= 0);
    const ownCols = (OWN_GSTIN_CHECK[sheet] || []).map((k) => target.findIndex((h) => norm(h) === norm(k))).filter((i) => i >= 0);
    data.forEach((line, i) => {
      req.forEach((c) => { if (blank(line[c])) add('error', sheet, 5 + i, target[c], 'Required value is empty.'); });
      ownCols.forEach((c) => {
        if (own && String(line[c]).toUpperCase() === own) {
          add('warning', sheet, 5 + i, target[c], 'This is your own GSTIN. This table is for supplies made through another e-commerce operator; the tool may reject it. (Exported as the report shows it.)');
        }
      });
      const rateCol = target.findIndex((h) => norm(h) === 'rate');
      if (rateCol >= 0 && !blank(line[rateCol]) && !t.rates.includes(Number(line[rateCol]))) {
        add('error', sheet, 5 + i, 'Rate', `${line[rateCol]} is not a GST rate the tool allows.`);
      }
    });

    out[sheet] = data;
  });

  if (!withFile) return { issues };
  // return { issues, buffer: fillWorkbook(t.buffer, out) };
  return { issues, buffer: fillWorkbook(t.buffer, out, { extraSheets }) };
}

export function gstr1FileName(gstin, toDate) {
  const d = new Date(`${String(toDate).slice(0, 10)}T00:00:00`);
  const period = Number.isNaN(d.getTime()) ? 'period' : `${String(d.getMonth() + 1).padStart(2, '0')}${d.getFullYear()}`;
  return `GSTR1_${String(gstin || 'NO-GSTIN').toUpperCase()}_${period}.xlsx`;
}

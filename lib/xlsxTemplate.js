
// /* XLSX TEMPLATE PATCHER (30-12-2026) - server only, no extra npm package.

//    Opens an .xlsx (a zip of XML parts), writes data rows into chosen sheets
//    and gives the file back. Every part that is not written to (styles, data
//    validations, sheet protection, hidden sheets, named ranges, unused sheets)
//    is copied byte-for-byte, so the official GSTR-1 workbook keeps its exact
//    layout. Used by lib/gstr1Export.js. */

// import zlib from 'zlib';

// /* ------------------------------------------------------------------ zip --- */

// const CRC_TABLE = (() => {
//   const t = new Uint32Array(256);
//   for (let n = 0; n < 256; n += 1) {
//     let c = n;
//     for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
//     t[n] = c >>> 0;
//   }
//   return t;
// })();

// function crc32(buf) {
//   let c = 0xffffffff;
//   for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
//   return (c ^ 0xffffffff) >>> 0;
// }

// export function readZip(buf) {
//   const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
//   if (eocd < 0) throw new Error('Template is not a valid .xlsx file.');
//   const count = buf.readUInt16LE(eocd + 10);
//   let p = buf.readUInt32LE(eocd + 16);
//   const entries = [];
//   for (let i = 0; i < count; i += 1) {
//     if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Template zip directory is damaged.');
//     const nameLen = buf.readUInt16LE(p + 28);
//     const extraLen = buf.readUInt16LE(p + 30);
//     const commentLen = buf.readUInt16LE(p + 32);
//     const localOffset = buf.readUInt32LE(p + 42);
//     const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
//     const localNameLen = buf.readUInt16LE(localOffset + 26);
//     const localExtraLen = buf.readUInt16LE(localOffset + 28);
//     const dataStart = localOffset + 30 + localNameLen + localExtraLen;
//     const compSize = buf.readUInt32LE(p + 20);
//     entries.push({
//       name,
//       versionMadeBy: buf.readUInt16LE(p + 4),
//       method: buf.readUInt16LE(p + 10),
//       time: buf.readUInt16LE(p + 12),
//       date: buf.readUInt16LE(p + 14),
//       crc: buf.readUInt32LE(p + 16),
//       compSize,
//       size: buf.readUInt32LE(p + 24),
//       internalAttr: buf.readUInt16LE(p + 36),
//       externalAttr: buf.readUInt32LE(p + 38),
//       raw: buf.subarray(dataStart, dataStart + compSize),
//     });
//     p += 46 + nameLen + extraLen + commentLen;
//   }
//   return entries;
// }

// export function entryText(entry) {
//   const data = entry.method === 0 ? entry.raw : zlib.inflateRawSync(entry.raw);
//   return data.toString('utf8');
// }

// /* replaced: Map(name -> string) of parts to write in place of the originals */
// export function writeZip(entries, replaced) {
//   const locals = [];
//   const centrals = [];
//   let offset = 0;
//   entries.forEach((e) => {
//     let { raw, crc, size, method } = e;
//     if (replaced.has(e.name)) {
//       const data = Buffer.from(replaced.get(e.name), 'utf8');
//       raw = zlib.deflateRawSync(data, { level: 6 });
//       crc = crc32(data);
//       size = data.length;
//       method = 8;
//     }
//     const name = Buffer.from(e.name, 'utf8');
//     const local = Buffer.alloc(30);
//     local.writeUInt32LE(0x04034b50, 0);
//     local.writeUInt16LE(20, 4);
//     local.writeUInt16LE(0, 6);
//     local.writeUInt16LE(method, 8);
//     local.writeUInt16LE(e.time, 10);
//     local.writeUInt16LE(e.date, 12);
//     local.writeUInt32LE(crc, 14);
//     local.writeUInt32LE(raw.length, 18);
//     local.writeUInt32LE(size, 22);
//     local.writeUInt16LE(name.length, 26);
//     local.writeUInt16LE(0, 28);
//     locals.push(local, name, raw);

//     const central = Buffer.alloc(46);
//     central.writeUInt32LE(0x02014b50, 0);
//     central.writeUInt16LE(e.versionMadeBy, 4);
//     central.writeUInt16LE(20, 6);
//     central.writeUInt16LE(0, 8);
//     central.writeUInt16LE(method, 10);
//     central.writeUInt16LE(e.time, 12);
//     central.writeUInt16LE(e.date, 14);
//     central.writeUInt32LE(crc, 16);
//     central.writeUInt32LE(raw.length, 20);
//     central.writeUInt32LE(size, 24);
//     central.writeUInt16LE(name.length, 28);
//     central.writeUInt16LE(0, 30);
//     central.writeUInt16LE(0, 32);
//     central.writeUInt16LE(0, 34);
//     central.writeUInt16LE(e.internalAttr, 36);
//     central.writeUInt32LE(e.externalAttr, 38);
//     central.writeUInt32LE(offset, 42);
//     centrals.push(central, name);
//     offset += 30 + name.length + raw.length;
//   });
//   const cdSize = centrals.reduce((s, b) => s + b.length, 0);
//   const end = Buffer.alloc(22);
//   end.writeUInt32LE(0x06054b50, 0);
//   end.writeUInt16LE(entries.length, 8);
//   end.writeUInt16LE(entries.length, 10);
//   end.writeUInt32LE(cdSize, 12);
//   end.writeUInt32LE(offset, 16);
//   return Buffer.concat([...locals, ...centrals, end]);
// }

// /* ------------------------------------------------------------ xml bits --- */

// export function colIndex(letters) {
//   let n = 0;
//   for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
//   return n - 1;
// }

// export function colLetters(index) {
//   let n = index + 1;
//   let s = '';
//   while (n > 0) {
//     const m = (n - 1) % 26;
//     s = String.fromCharCode(65 + m) + s;
//     n = Math.floor((n - 1) / 26);
//   }
//   return s;
// }

// export function unescapeXml(s) {
//   return String(s)
//     .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
//     .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
//     .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
//     .replace(/&amp;/g, '&');
// }

// function escapeXml(s) {
//   return String(s)
//     // eslint-disable-next-line no-control-regex
//     .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
//     .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// }

// export function parseSharedStrings(xml) {
//   const out = [];
//   const re = /<si>([\s\S]*?)<\/si>/g;
//   let m;
//   while ((m = re.exec(xml))) {
//     const parts = [];
//     const tr = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
//     let t;
//     while ((t = tr.exec(m[1]))) parts.push(unescapeXml(t[1]));
//     out.push(parts.join(''));
//   }
//   return out;
// }

// const ROW_RE = /<row\b[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g;
// const CELL_RE = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;

// function attr(tag, name) {
//   const m = tag.match(new RegExp(`\\b${name}="([^"]*)"`));
//   return m ? m[1] : null;
// }

// /* rows of a sheet: Map(rowNumber -> row xml) plus the text around sheetData */
// export function splitSheet(xml) {
//   const start = xml.indexOf('<sheetData');
//   const end = xml.indexOf('</sheetData>');
//   if (start < 0) throw new Error('Sheet has no data section.');
//   if (end < 0) {
//     // <sheetData/> self-closed
//     const close = xml.indexOf('/>', start);
//     return { head: xml.slice(0, start) + '<sheetData>', rows: new Map(), tail: '</sheetData>' + xml.slice(close + 2) };
//   }
//   const open = xml.indexOf('>', start) + 1;
//   const rows = new Map();
//   const body = xml.slice(open, end);
//   let m;
//   ROW_RE.lastIndex = 0;
//   while ((m = ROW_RE.exec(body))) rows.set(Number(attr(m[0], 'r')), m[0]);
//   return { head: xml.slice(0, open), rows, tail: xml.slice(end) };
// }

// /* values of one row: Map(colIndex -> value) (shared strings resolved) */
// export function rowValues(rowXml, sst) {
//   const out = new Map();
//   if (!rowXml) return out;
//   let m;
//   CELL_RE.lastIndex = 0;
//   while ((m = CELL_RE.exec(rowXml))) {
//     const ref = attr(m[1], 'r');
//     if (!ref) continue;
//     const col = colIndex(ref.replace(/\d+/g, ''));
//     const type = attr(m[1], 't');
//     const inner = m[2] || '';
//     let value = null;
//     if (type === 'inlineStr') {
//       const parts = [];
//       const tr = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
//       let t;
//       while ((t = tr.exec(inner))) parts.push(unescapeXml(t[1]));
//       value = parts.join('');
//     } else {
//       const v = inner.match(/<v>([\s\S]*?)<\/v>/);
//       if (v) value = type === 's' ? sst[Number(v[1])] : unescapeXml(v[1]);
//     }
//     out.set(col, value);
//   }
//   return out;
// }

// function cellStyles(rowXml) {
//   const out = new Map();
//   if (!rowXml) return out;
//   let m;
//   CELL_RE.lastIndex = 0;
//   while ((m = CELL_RE.exec(rowXml))) {
//     const ref = attr(m[1], 'r');
//     if (!ref) continue;
//     out.set(colIndex(ref.replace(/\d+/g, '')), attr(m[1], 's'));
//   }
//   return out;
// }

// function columnStyles(head) {
//   const out = [];
//   const re = /<col\b[^>]*\/>/g;
//   let m;
//   while ((m = re.exec(head))) {
//     const min = Number(attr(m[0], 'min'));
//     const max = Math.min(Number(attr(m[0], 'max')), 200);
//     const style = attr(m[0], 'style');
//     if (style) for (let c = min; c <= max; c += 1) out[c - 1] = style;
//   }
//   return out;
// }

// function buildRow(rowNo, values, baseRow, colStyle) {
//   let open = `<row r="${rowNo}">`;
//   if (baseRow) {
//     const tag = baseRow.match(/^<row\b[^>]*?>/)[0].replace(/\/>$/, '>');
//     open = tag.replace(/\br="\d+"/, `r="${rowNo}"`);
//   }
//   const styles = cellStyles(baseRow);
//   const cols = new Set([...styles.keys()]);
//   values.forEach((v, i) => { if (v !== '' && v !== null && v !== undefined) cols.add(i); });
//   const cells = [...cols].sort((a, b) => a - b).map((c) => {
//     const ref = `${colLetters(c)}${rowNo}`;
//     const s = styles.get(c) ?? colStyle[c] ?? null;
//     const sAttr = s !== null && s !== undefined ? ` s="${s}"` : '';
//     const v = values[c];
//     if (v === '' || v === null || v === undefined) return `<c r="${ref}"${sAttr}/>`;
//     if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}"${sAttr}><v>${v}</v></c>`;
//     return `<c r="${ref}"${sAttr} t="inlineStr"><is><t xml:space="preserve">${escapeXml(v)}</t></is></c>`;
//   });
//   return `${open}${cells.join('')}</row>`;
// }

// /* ------------------------------------------------ row-3 summary totals --- */

// function shiftFormula(formula, delta) {
//   return formula.replace(/(\$?)([A-Z]{1,3})(\$?)(\d+)/g, (all, d1, col, d2, row) =>
//     (d1 ? all : `${colLetters(colIndex(col) + delta)}${d2}${row}`));
// }

// /* evaluates the summary formulas the GSTR-1 template uses, over the data
//    rows written (row numbers start at firstRow). Unknown formula: null. */
// function evaluate(formula, data, firstRow) {
//   const f = formula.replace(/\s+/g, '');
//   const cell = (r, c) => data[r - firstRow]?.[c];
//   const nonBlank = (v) => v !== '' && v !== null && v !== undefined;
//   const inRange = (from, to) => {
//     const rows = [];
//     for (let r = Math.max(from, firstRow); r <= Math.min(to, firstRow + data.length - 1); r += 1) rows.push(r);
//     return rows;
//   };
//   const range = (s) => {
//     const m = s.match(/^\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)$/);
//     return m ? { col: colIndex(m[1]), from: Number(m[2]), to: Number(m[4]) } : null;
//   };
//   const num = (v) => (typeof v === 'number' ? v : 0);

//   let m = f.match(/^SUM\(([^,()]+)\)$/);
//   if (m) {
//     const r = range(m[1]);
//     if (!r) return null;
//     return inRange(r.from, r.to).reduce((s, row) => s + num(cell(row, r.col)), 0);
//   }
//   m = f.match(/^SUMPRODUCT\(\(([^()<>]+)<>""\)\/COUNTIF\(([^,()]+),[^()]+&""\)\)$/);
//   if (m) {
//     const r = range(m[1]);
//     if (!r) return null;
//     const seen = new Set();
//     inRange(r.from, r.to).forEach((row) => {
//       const v = cell(row, r.col);
//       if (nonBlank(v)) seen.add(String(v).toUpperCase());
//     });
//     return seen.size;
//   }
//   m = f.match(/^SUMPRODUCT\(1\/COUNTIF\(([^,()]+),[^()]+&""\),([^,()]+)\)$/);
//   if (m) {
//     const k = range(m[1]);
//     const v = range(m[2]);
//     if (!k || !v) return null;
//     const rows = inRange(k.from, k.to);
//     const counts = new Map();
//     rows.forEach((row) => {
//       const key = String(cell(row, k.col) ?? '').toUpperCase();
//       counts.set(key, (counts.get(key) || 0) + 1);
//     });
//     return rows.reduce((s, row) => {
//       const key = String(cell(row, k.col) ?? '').toUpperCase();
//       return s + num(cell(row - k.from + v.from, v.col)) / (counts.get(key) || 1);
//     }, 0);
//   }
//   if (/^(SUMIF\([^()]+\)\+?)+$/.test(f)) {
//     let total = 0;
//     const re = /SUMIF\(([^,()]+),"([^"]*)",([^,()]+)\)/g;
//     let s;
//     while ((s = re.exec(f))) {
//       const c = range(s[1]);
//       const v = range(s[3]);
//       if (!c || !v) return null;
//       inRange(c.from, c.to).forEach((row) => {
//         const crit = String(cell(row, c.col) ?? '');
//         if (crit.toUpperCase() === s[2].toUpperCase()) total += num(cell(row - c.from + v.from, v.col));
//       });
//     }
//     return total;
//   }
//   return null;
// }

// function fillSummaryRow(rowXml, data, firstRow) {
//   if (!rowXml) return rowXml;
//   const shared = new Map(); // si -> { col, text }
//   let m;
//   CELL_RE.lastIndex = 0;
//   while ((m = CELL_RE.exec(rowXml))) {
//     const inner = m[2] || '';
//     const fm = inner.match(/<f\b([^>]*)>([\s\S]*?)<\/f>/);
//     if (fm && attr(fm[1], 't') === 'shared' && attr(fm[1], 'si') !== null) {
//       shared.set(attr(fm[1], 'si'), { col: colIndex(attr(m[1], 'r').replace(/\d+/g, '')), text: unescapeXml(fm[2]) });
//     }
//   }
//   return rowXml.replace(CELL_RE, (all, attrs, inner) => {
//     if (!inner || !inner.includes('<f')) return all;
//     const col = colIndex(attr(attrs, 'r').replace(/\d+/g, ''));
//     const full = inner.match(/<f\b([^>]*)>([\s\S]*?)<\/f>/);
//     let formula = full ? unescapeXml(full[2]) : null;
//     if (!formula) {
//       const child = inner.match(/<f\b([^>]*)\/>/);
//       const master = child && shared.get(attr(child[1], 'si'));
//       if (master) formula = shiftFormula(master.text, col - master.col);
//     }
//     if (!formula) return all;
//     const value = evaluate(formula, data, firstRow);
//     if (value === null || !Number.isFinite(value)) return all;
//     const rounded = Math.round(value * 100) / 100;
//     const body = /<v>[\s\S]*?<\/v>/.test(inner) ? inner.replace(/<v>[\s\S]*?<\/v>/, `<v>${rounded}</v>`) : `${inner}<v>${rounded}</v>`;
//     return `<c${attrs}>${body}</c>`;
//   });
// }

// /* ------------------------------------------------------------ workbook --- */

// /* sheet name -> part path, from workbook.xml and its relationships */
// export function sheetPaths(entries) {
//   const byName = new Map(entries.map((e) => [e.name, e]));
//   const wb = entryText(byName.get('xl/workbook.xml'));
//   const rels = entryText(byName.get('xl/_rels/workbook.xml.rels'));
//   const target = new Map();
//   const rr = /<Relationship\b[^>]*\/>/g;
//   let m;
//   while ((m = rr.exec(rels))) target.set(attr(m[0], 'Id'), attr(m[0], 'Target'));
//   const out = new Map();
//   const sr = /<sheet\b[^>]*\/>/g;
//   while ((m = sr.exec(wb))) {
//     const name = unescapeXml(attr(m[0], 'name'));
//     const t = target.get(attr(m[0], 'r:id'));
//     if (t) out.set(name, t.startsWith('/') ? t.slice(1) : `xl/${t}`);
//   }
//   return out;
// }

// /* Fill a workbook.
//    sheets: { [sheetName]: rows[][] } - rows are written from row `firstRow`.
//    Row `summaryRow` keeps its formulas; their cached values are recalculated. */
// export function fillWorkbook(templateBuffer, sheets, { firstRow = 5, summaryRow = 3 } = {}) {
//   const entries = readZip(templateBuffer);
//   const byName = new Map(entries.map((e) => [e.name, e]));
//   const paths = sheetPaths(entries);
//   const replaced = new Map();

//   Object.entries(sheets).forEach(([sheetName, data]) => {
//     const path = paths.get(sheetName);
//     if (!path || !byName.has(path)) throw new Error(`Template has no sheet "${sheetName}".`);
//     const xml = entryText(byName.get(path));
//     const { head, rows, tail } = splitSheet(xml);
//     const colStyle = columnStyles(head);
//     const template = rows.get(firstRow) || null;

//     data.forEach((values, i) => {
//       const rowNo = firstRow + i;
//       rows.set(rowNo, buildRow(rowNo, values, rows.get(rowNo) || template, colStyle));
//     });
//     if (rows.has(summaryRow)) rows.set(summaryRow, fillSummaryRow(rows.get(summaryRow), data, firstRow));

//     const ordered = [...rows.keys()].sort((a, b) => a - b);
//     const lastRow = ordered[ordered.length - 1] || 1;
//     const newHead = head.replace(/<dimension ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/, (all, c1, r1, c2, r2) =>
//       `<dimension ref="${c1}${r1}:${c2}${Math.max(Number(r2), lastRow)}"`);
//     replaced.set(path, newHead + ordered.map((r) => rows.get(r)).join('') + tail);
//   });

//   /* Excel recalculates every formula when the file opens */
//   const wbEntry = byName.get('xl/workbook.xml');
//   const wb = entryText(wbEntry);
//   replaced.set('xl/workbook.xml', /<calcPr\b[^>]*fullCalcOnLoad/.test(wb)
//     ? wb
//     : wb.replace(/<calcPr\b/, '<calcPr fullCalcOnLoad="1"'));

//   return writeZip(entries, replaced);
// }




/* XLSX TEMPLATE PATCHER (30-12-2026) - server only, no extra npm package.

   Opens an .xlsx (a zip of XML parts), writes data rows into chosen sheets
   and gives the file back. Every part that is not written to (styles, data
   validations, sheet protection, hidden sheets, named ranges, unused sheets)
   is copied byte-for-byte, so the official GSTR-1 workbook keeps its exact
   layout. Used by lib/gstr1Export.js. */

import zlib from 'zlib';

/* ------------------------------------------------------------------ zip --- */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function readZip(buf) {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error('Template is not a valid .xlsx file.');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const entries = [];
  for (let i = 0; i < count; i += 1) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Template zip directory is damaged.');
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    const localNameLen = buf.readUInt16LE(localOffset + 26);
    const localExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const compSize = buf.readUInt32LE(p + 20);
    entries.push({
      name,
      versionMadeBy: buf.readUInt16LE(p + 4),
      method: buf.readUInt16LE(p + 10),
      time: buf.readUInt16LE(p + 12),
      date: buf.readUInt16LE(p + 14),
      crc: buf.readUInt32LE(p + 16),
      compSize,
      size: buf.readUInt32LE(p + 24),
      internalAttr: buf.readUInt16LE(p + 36),
      externalAttr: buf.readUInt32LE(p + 38),
      raw: buf.subarray(dataStart, dataStart + compSize),
    });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

export function entryText(entry) {
  const data = entry.method === 0 ? entry.raw : zlib.inflateRawSync(entry.raw);
  return data.toString('utf8');
}

/* replaced: Map(name -> string) of parts to write in place of the originals */
export function writeZip(entries, replaced) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  entries.forEach((e) => {
    let { raw, crc, size, method } = e;
    if (replaced.has(e.name)) {
      const data = Buffer.from(replaced.get(e.name), 'utf8');
      raw = zlib.deflateRawSync(data, { level: 6 });
      crc = crc32(data);
      size = data.length;
      method = 8;
    }
    const name = Buffer.from(e.name, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(e.time, 10);
    local.writeUInt16LE(e.date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(raw.length, 18);
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, name, raw);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(e.versionMadeBy, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(e.time, 12);
    central.writeUInt16LE(e.date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(raw.length, 20);
    central.writeUInt32LE(size, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(e.internalAttr, 36);
    central.writeUInt32LE(e.externalAttr, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += 30 + name.length + raw.length;
  });
  const cdSize = centrals.reduce((s, b) => s + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cdSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}

/* ------------------------------------------------------------ xml bits --- */

export function colIndex(letters) {
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

export function colLetters(index) {
  let n = index + 1;
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export function unescapeXml(s) {
  return String(s)
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&amp;/g, '&');
}

function escapeXml(s) {
  return String(s)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function parseSharedStrings(xml) {
  const out = [];
  const re = /<si>([\s\S]*?)<\/si>/g;
  let m;
  while ((m = re.exec(xml))) {
    const parts = [];
    const tr = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
    let t;
    while ((t = tr.exec(m[1]))) parts.push(unescapeXml(t[1]));
    out.push(parts.join(''));
  }
  return out;
}

const ROW_RE = /<row\b[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g;
const CELL_RE = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;

function attr(tag, name) {
  const m = tag.match(new RegExp(`\\b${name}="([^"]*)"`));
  return m ? m[1] : null;
}

/* rows of a sheet: Map(rowNumber -> row xml) plus the text around sheetData */
export function splitSheet(xml) {
  const start = xml.indexOf('<sheetData');
  const end = xml.indexOf('</sheetData>');
  if (start < 0) throw new Error('Sheet has no data section.');
  if (end < 0) {
    // <sheetData/> self-closed
    const close = xml.indexOf('/>', start);
    return { head: xml.slice(0, start) + '<sheetData>', rows: new Map(), tail: '</sheetData>' + xml.slice(close + 2) };
  }
  const open = xml.indexOf('>', start) + 1;
  const rows = new Map();
  const body = xml.slice(open, end);
  let m;
  ROW_RE.lastIndex = 0;
  while ((m = ROW_RE.exec(body))) rows.set(Number(attr(m[0], 'r')), m[0]);
  return { head: xml.slice(0, open), rows, tail: xml.slice(end) };
}

/* values of one row: Map(colIndex -> value) (shared strings resolved) */
export function rowValues(rowXml, sst) {
  const out = new Map();
  if (!rowXml) return out;
  let m;
  CELL_RE.lastIndex = 0;
  while ((m = CELL_RE.exec(rowXml))) {
    const ref = attr(m[1], 'r');
    if (!ref) continue;
    const col = colIndex(ref.replace(/\d+/g, ''));
    const type = attr(m[1], 't');
    const inner = m[2] || '';
    let value = null;
    if (type === 'inlineStr') {
      const parts = [];
      const tr = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
      let t;
      while ((t = tr.exec(inner))) parts.push(unescapeXml(t[1]));
      value = parts.join('');
    } else {
      const v = inner.match(/<v>([\s\S]*?)<\/v>/);
      if (v) value = type === 's' ? sst[Number(v[1])] : unescapeXml(v[1]);
    }
    out.set(col, value);
  }
  return out;
}

function cellStyles(rowXml) {
  const out = new Map();
  if (!rowXml) return out;
  let m;
  CELL_RE.lastIndex = 0;
  while ((m = CELL_RE.exec(rowXml))) {
    const ref = attr(m[1], 'r');
    if (!ref) continue;
    out.set(colIndex(ref.replace(/\d+/g, '')), attr(m[1], 's'));
  }
  return out;
}

function columnStyles(head) {
  const out = [];
  const re = /<col\b[^>]*\/>/g;
  let m;
  while ((m = re.exec(head))) {
    const min = Number(attr(m[0], 'min'));
    const max = Math.min(Number(attr(m[0], 'max')), 200);
    const style = attr(m[0], 'style');
    if (style) for (let c = min; c <= max; c += 1) out[c - 1] = style;
  }
  return out;
}

function buildRow(rowNo, values, baseRow, colStyle) {
  let open = `<row r="${rowNo}">`;
  if (baseRow) {
    const tag = baseRow.match(/^<row\b[^>]*?>/)[0].replace(/\/>$/, '>');
    open = tag.replace(/\br="\d+"/, `r="${rowNo}"`);
  }
  const styles = cellStyles(baseRow);
  const cols = new Set([...styles.keys()]);
  values.forEach((v, i) => { if (v !== '' && v !== null && v !== undefined) cols.add(i); });
  const cells = [...cols].sort((a, b) => a - b).map((c) => {
    const ref = `${colLetters(c)}${rowNo}`;
    const s = styles.get(c) ?? colStyle[c] ?? null;
    const sAttr = s !== null && s !== undefined ? ` s="${s}"` : '';
    const v = values[c];
    if (v === '' || v === null || v === undefined) return `<c r="${ref}"${sAttr}/>`;
    if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}"${sAttr}><v>${v}</v></c>`;
    return `<c r="${ref}"${sAttr} t="inlineStr"><is><t xml:space="preserve">${escapeXml(v)}</t></is></c>`;
  });
  return `${open}${cells.join('')}</row>`;
}

/* ------------------------------------------------ row-3 summary totals --- */

function shiftFormula(formula, delta) {
  return formula.replace(/(\$?)([A-Z]{1,3})(\$?)(\d+)/g, (all, d1, col, d2, row) =>
    (d1 ? all : `${colLetters(colIndex(col) + delta)}${d2}${row}`));
}

/* evaluates the summary formulas the GSTR-1 template uses, over the data
   rows written (row numbers start at firstRow). Unknown formula: null. */
function evaluate(formula, data, firstRow) {
  const f = formula.replace(/\s+/g, '');
  const cell = (r, c) => data[r - firstRow]?.[c];
  const nonBlank = (v) => v !== '' && v !== null && v !== undefined;
  const inRange = (from, to) => {
    const rows = [];
    for (let r = Math.max(from, firstRow); r <= Math.min(to, firstRow + data.length - 1); r += 1) rows.push(r);
    return rows;
  };
  const range = (s) => {
    const m = s.match(/^\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)$/);
    return m ? { col: colIndex(m[1]), from: Number(m[2]), to: Number(m[4]) } : null;
  };
  const num = (v) => (typeof v === 'number' ? v : 0);

  let m = f.match(/^SUM\(([^,()]+)\)$/);
  if (m) {
    const r = range(m[1]);
    if (!r) return null;
    return inRange(r.from, r.to).reduce((s, row) => s + num(cell(row, r.col)), 0);
  }
  m = f.match(/^SUMPRODUCT\(\(([^()<>]+)<>""\)\/COUNTIF\(([^,()]+),[^()]+&""\)\)$/);
  if (m) {
    const r = range(m[1]);
    if (!r) return null;
    const seen = new Set();
    inRange(r.from, r.to).forEach((row) => {
      const v = cell(row, r.col);
      if (nonBlank(v)) seen.add(String(v).toUpperCase());
    });
    return seen.size;
  }
  m = f.match(/^SUMPRODUCT\(1\/COUNTIF\(([^,()]+),[^()]+&""\),([^,()]+)\)$/);
  if (m) {
    const k = range(m[1]);
    const v = range(m[2]);
    if (!k || !v) return null;
    const rows = inRange(k.from, k.to);
    const counts = new Map();
    rows.forEach((row) => {
      const key = String(cell(row, k.col) ?? '').toUpperCase();
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return rows.reduce((s, row) => {
      const key = String(cell(row, k.col) ?? '').toUpperCase();
      return s + num(cell(row - k.from + v.from, v.col)) / (counts.get(key) || 1);
    }, 0);
  }
  if (/^(SUMIF\([^()]+\)\+?)+$/.test(f)) {
    let total = 0;
    const re = /SUMIF\(([^,()]+),"([^"]*)",([^,()]+)\)/g;
    let s;
    while ((s = re.exec(f))) {
      const c = range(s[1]);
      const v = range(s[3]);
      if (!c || !v) return null;
      inRange(c.from, c.to).forEach((row) => {
        const crit = String(cell(row, c.col) ?? '');
        if (crit.toUpperCase() === s[2].toUpperCase()) total += num(cell(row - c.from + v.from, v.col));
      });
    }
    return total;
  }
  return null;
}

function fillSummaryRow(rowXml, data, firstRow) {
  if (!rowXml) return rowXml;
  const shared = new Map(); // si -> { col, text }
  let m;
  CELL_RE.lastIndex = 0;
  while ((m = CELL_RE.exec(rowXml))) {
    const inner = m[2] || '';
    const fm = inner.match(/<f\b([^>]*)>([\s\S]*?)<\/f>/);
    if (fm && attr(fm[1], 't') === 'shared' && attr(fm[1], 'si') !== null) {
      shared.set(attr(fm[1], 'si'), { col: colIndex(attr(m[1], 'r').replace(/\d+/g, '')), text: unescapeXml(fm[2]) });
    }
  }
  return rowXml.replace(CELL_RE, (all, attrs, inner) => {
    if (!inner || !inner.includes('<f')) return all;
    const col = colIndex(attr(attrs, 'r').replace(/\d+/g, ''));
    const full = inner.match(/<f\b([^>]*)>([\s\S]*?)<\/f>/);
    let formula = full ? unescapeXml(full[2]) : null;
    if (!formula) {
      const child = inner.match(/<f\b([^>]*)\/>/);
      const master = child && shared.get(attr(child[1], 'si'));
      if (master) formula = shiftFormula(master.text, col - master.col);
    }
    if (!formula) return all;
    const value = evaluate(formula, data, firstRow);
    if (value === null || !Number.isFinite(value)) return all;
    const rounded = Math.round(value * 100) / 100;
    const body = /<v>[\s\S]*?<\/v>/.test(inner) ? inner.replace(/<v>[\s\S]*?<\/v>/, `<v>${rounded}</v>`) : `${inner}<v>${rounded}</v>`;
    return `<c${attrs}>${body}</c>`;
  });
}

/* ------------------------------------------------------------ workbook --- */

/* sheet name -> part path, from workbook.xml and its relationships */
export function sheetPaths(entries) {
  const byName = new Map(entries.map((e) => [e.name, e]));
  const wb = entryText(byName.get('xl/workbook.xml'));
  const rels = entryText(byName.get('xl/_rels/workbook.xml.rels'));
  const target = new Map();
  const rr = /<Relationship\b[^>]*\/>/g;
  let m;
  while ((m = rr.exec(rels))) target.set(attr(m[0], 'Id'), attr(m[0], 'Target'));
  const out = new Map();
  const sr = /<sheet\b[^>]*\/>/g;
  while ((m = sr.exec(wb))) {
    const name = unescapeXml(attr(m[0], 'name'));
    const t = target.get(attr(m[0], 'r:id'));
    if (t) out.set(name, t.startsWith('/') ? t.slice(1) : `xl/${t}`);
  }
  return out;
}

/* Fill a workbook.
   sheets: { [sheetName]: rows[][] } - rows are written from row `firstRow`.
   Row `summaryRow` keeps its formulas; their cached values are recalculated. */
// export function fillWorkbook(templateBuffer, sheets, { firstRow = 5, summaryRow = 3 } = {}) {
/* extraSheets (01-01-2027): optional plain sheets added after the template's
   own sheets (GST Summary POS / ECOM / WSP). Empty = output exactly as before. */
export function fillWorkbook(templateBuffer, sheets, { firstRow = 5, summaryRow = 3, extraSheets = [] } = {}) {
  const entries = readZip(templateBuffer);
  const byName = new Map(entries.map((e) => [e.name, e]));
  const paths = sheetPaths(entries);
  const replaced = new Map();

  Object.entries(sheets).forEach(([sheetName, data]) => {
    const path = paths.get(sheetName);
    if (!path || !byName.has(path)) throw new Error(`Template has no sheet "${sheetName}".`);
    const xml = entryText(byName.get(path));
    const { head, rows, tail } = splitSheet(xml);
    const colStyle = columnStyles(head);
    const template = rows.get(firstRow) || null;

    data.forEach((values, i) => {
      const rowNo = firstRow + i;
      rows.set(rowNo, buildRow(rowNo, values, rows.get(rowNo) || template, colStyle));
    });
    if (rows.has(summaryRow)) rows.set(summaryRow, fillSummaryRow(rows.get(summaryRow), data, firstRow));

    const ordered = [...rows.keys()].sort((a, b) => a - b);
    const lastRow = ordered[ordered.length - 1] || 1;
    const newHead = head.replace(/<dimension ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/, (all, c1, r1, c2, r2) =>
      `<dimension ref="${c1}${r1}:${c2}${Math.max(Number(r2), lastRow)}"`);
    replaced.set(path, newHead + ordered.map((r) => rows.get(r)).join('') + tail);
  });

  /* Excel recalculates every formula when the file opens */
  const wbEntry = byName.get('xl/workbook.xml');
  const wb = entryText(wbEntry);
  replaced.set('xl/workbook.xml', /<calcPr\b[^>]*fullCalcOnLoad/.test(wb)
    ? wb
    : wb.replace(/<calcPr\b/, '<calcPr fullCalcOnLoad="1"'));

  // return writeZip(entries, replaced);
  const allEntries = extraSheets && extraSheets.length ? appendSheets(entries, replaced, extraSheets) : entries;
  return writeZip(allEntries, replaced);
}

/* Adds plain worksheets at the end of the workbook (01-01-2027).
   extraSheets: [{ name, headers: [], rows: [[cells]] }] - text cells are
   written inline (sharedStrings untouched), numbers as numbers. The template's
   own sheets keep their parts and positions. Returns the new entry list; the
   XML of the new and changed parts is put in `replaced`. */
function appendSheets(entries, replaced, extraSheets) {
  const byName = new Map(entries.map((e) => [e.name, e]));
  const textOf = (name) => (replaced.has(name) ? replaced.get(name) : entryText(byName.get(name)));
  let wb = textOf('xl/workbook.xml');
  let rels = textOf('xl/_rels/workbook.xml.rels');
  let types = textOf('[Content_Types].xml');

  const taken = new Set([...sheetPaths(entries).keys()].map((n) => n.toLowerCase()));
  let sheetNo = entries.reduce((max, e) => {
    const m = e.name.match(/^xl\/worksheets\/sheet(\d+)\.xml$/);
    return m ? Math.max(max, Number(m[1])) : max;
  }, 0);
  let sheetId = 0;
  const idRx = /<sheet\b[^>]*\bsheetId="(\d+)"/g;
  let m;
  while ((m = idRx.exec(wb))) sheetId = Math.max(sheetId, Number(m[1]));

  const stamp = entries[0] || { time: 0, date: 0 };
  const added = [];
  extraSheets.forEach((extra, i) => {
    const name = String(extra?.name || '').replace(/[[\]:*?/\\]/g, '').trim().slice(0, 31);
    if (!name || taken.has(name.toLowerCase())) return;
    taken.add(name.toLowerCase());
    sheetNo += 1;
    sheetId += 1;
    const part = `xl/worksheets/sheet${sheetNo}.xml`;
    const rId = `rIdExtra${i + 1}`;
    replaced.set(part, plainSheetXml(extra.headers || [], extra.rows || []));
    added.push({
      name: part, versionMadeBy: 20, method: 8, time: stamp.time, date: stamp.date,
      crc: 0, compSize: 0, size: 0, internalAttr: 0, externalAttr: 0, raw: Buffer.alloc(0),
    });
    wb = wb.replace('</sheets>', `<sheet name="${escapeXml(name)}" sheetId="${sheetId}" r:id="${rId}"/></sheets>`);
    rels = rels.replace('</Relationships>',
      `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${sheetNo}.xml"/></Relationships>`);
    types = types.replace('</Types>',
      `<Override PartName="/${part}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`);
  });
  if (!added.length) return entries;
  replaced.set('xl/workbook.xml', wb);
  replaced.set('xl/_rels/workbook.xml.rels', rels);
  replaced.set('[Content_Types].xml', types);
  return [...entries, ...added];
}

function plainSheetXml(headers, rows) {
  const cell = (value, ref) => {
    if (typeof value === 'number' && Number.isFinite(value)) return `<c r="${ref}"><v>${value}</v></c>`;
    if (value === null || value === undefined || value === '') return '';
    return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
  };
  const line = (values, r) => `<row r="${r}">${values.map((v, c) => cell(v, `${colLetters(c)}${r}`)).join('')}</row>`;
  const body = [line(headers, 1), ...rows.map((values, i) => line(values || [], i + 2))].join('');
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + `<sheetData>${body}</sheetData></worksheet>`;
}




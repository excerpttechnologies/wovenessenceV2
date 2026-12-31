import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { json, requireReportScope } from '@/lib/reports';
import { buildGstr1Json, gstr1JsonFileName } from '@/lib/gstr1Json';
import { validateGstr1Json } from '@/lib/gstr1Schema';
import { writeZip } from '@/lib/xlsxTemplate';

/* /api/reports/gst-summary/gstr1-json  (31-12-2026)
   "Download All JSON" on the GST Summary page: the GSTR-1 JSON for manual
   upload on the GST portal (same format as GST Returns Offline Tool V3.2.4),
   checked against the official GSTR-1 schema v4.1. Read-only: nothing is
   saved and nothing is sent to GST.

   POST { payloads: [{ business, gstin, fromDate, toDate, sheets }], check }
        one payload per supplier GSTIN (the same rows the GSTR-1 Excel uses)
        check: true -> { results: [{ gstin, fileName, issues, totals }] }
        otherwise   -> any error -> 422 { results }
                       one GSTIN -> the .json file, several -> one .zip */

export const runtime = 'nodejs';

const LARGE_FILE = 5 * 1024 * 1024;

async function allowed(session, business) {
  const sp = new URLSearchParams({ business: String(business || ''), allLocations: '1' });
  const scope = await requireReportScope(session, sp, { allowAllLocations: true });
  if (!scope.ok) return { response: scope.response };
  if (!scope.businessId) return { response: json({ error: 'Select a business to run the GST report.' }, 422) };
  const denied = await screenDenialAny({
    session,
    screens: [SCREENS.GST_SUMMARY, SCREENS.GST_REPORT],
    action: PERM.READ,
    businessId: scope.businessId,
    label: 'the GST summary',
  });
  if (denied) return { response: json({ error: denied.message, code: denied.code }, 403) };
  return {};
}

/* DOS date/time for zip entries */
function dosTime(d) {
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

export async function POST(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);
  let body;
  try { body = await req.json(); } catch { return json({ error: 'Send the report rows as JSON.' }, 400); }
  const payloads = Array.isArray(body?.payloads) ? body.payloads : [];
  if (!payloads.length) return json({ error: 'No report rows were sent.' }, 422);

  await dbConnect();
  const checked = new Set();
  for (const p of payloads) {
    const id = String(p?.business || '');
    if (checked.has(id)) continue;
    const gate = await allowed(session, id);
    if (gate.response) return gate.response;
    checked.add(id);
    if (!Array.isArray(p.sheets)) return json({ error: 'No report rows were sent.' }, 422);
  }

  const now = new Date();
  const results = payloads.map((p) => {
    try {
      const built = buildGstr1Json({ gstin: p.gstin, fromDate: p.fromDate, toDate: p.toDate, sheets: p.sheets });
      const schemaIssues = validateGstr1Json(built.json);
      const text = JSON.stringify(built.json);
      const issues = [...built.issues, ...schemaIssues];
      if (Buffer.byteLength(text, 'utf8') > LARGE_FILE) {
        issues.push({ level: 'warning', sheet: '', row: '', column: '', message: `The JSON is ${(Buffer.byteLength(text, 'utf8') / 1048576).toFixed(1)} MB. If the GST portal refuses a file this large, use GST Returns Offline Tool for this period.` });
      }
      return { gstin: String(p.gstin || '').toUpperCase(), fileName: gstr1JsonFileName(p.gstin, now), issues, totals: built.totals, text };
    } catch (err) {
      return { gstin: String(p.gstin || '').toUpperCase(), fileName: '', issues: [{ level: 'error', sheet: '', row: '', column: '', message: err.message || 'Could not build the GSTR-1 JSON.' }], totals: {}, text: '' };
    }
  });
  const summary = results.map(({ text, ...r }) => r);
  if (body.check) return json({ results: summary });
  if (results.some((r) => r.issues.some((i) => i.level === 'error'))) return json({ results: summary }, 422);

  if (results.length === 1) {
    return new Response(results[0].text, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${results[0].fileName}"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  /* several GSTINs: one zip, one JSON per GSTIN (zip writer of lib/xlsxTemplate) */
  const { time, date } = dosTime(new Date(now.getTime()));
  const used = new Set();
  const entries = [];
  const files = new Map();
  results.forEach((r) => {
    let name = r.fileName;
    for (let n = 2; used.has(name); n += 1) name = r.fileName.replace(/\.json$/, `_${n}.json`);
    used.add(name);
    entries.push({ name, raw: Buffer.alloc(0), crc: 0, size: 0, method: 0, time, date, versionMadeBy: 20, internalAttr: 0, externalAttr: 0 });
    files.set(name, r.text);
  });
  const zip = writeZip(entries, files);
  const ist = new Date(now.getTime() + 330 * 60000);
  const stamp = `${String(ist.getUTCDate()).padStart(2, '0')}${String(ist.getUTCMonth() + 1).padStart(2, '0')}${ist.getUTCFullYear()}`;
  return new Response(zip, {
    status: 200,
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="returns_${stamp}_R1_GSTR1_JSON.zip"`,
      'Cache-Control': 'no-store',
    },
  });
}


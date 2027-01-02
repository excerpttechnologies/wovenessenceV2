
// import dbConnect from '@/lib/db';
// import { requireSession } from '@/lib/session';
// import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
// import Business from '@/models/Business';
// import CompanyLocation from '@/models/CompanyLocation';
// import { json, requireReportScope } from '@/lib/reports';
// import { buildGstr1, gstr1FileName } from '@/lib/gstr1Export';

// /* /api/reports/gst-summary/gstr1-excel  (30-12-2026)

//    "Download All Excel" on the GST Summary page, written into the official
//    GSTR1_Excel_Workbook_Template_V2.2.xlsx so GST Returns Offline Tool V3.2.4
//    imports it. Read-only: nothing is saved.

//    GET  ?business=           -> the GSTINs of the locations this user may see:
//                                 { groups: [{ gstin, locations: [{ id, name }] }] }
//                                 (a location without its own GSTIN uses the business's)
//    POST { gstin, fromDate, toDate, sheets: [{ sheet, headers, rows }], check, force }
//         check: true  -> { issues } only
//         otherwise    -> the .xlsx; with errors and no force -> 422 { issues } */

// export const runtime = 'nodejs';

// async function guard(session, businessId) {
//   const denied = await screenDenialAny({
//     session,
//     screens: [SCREENS.GST_SUMMARY, SCREENS.GST_REPORT],
//     action: PERM.READ,
//     businessId,
//     label: 'the GST summary',
//   });
//   return denied ? json({ error: denied.message, code: denied.code }, 403) : null;
// }

// export async function GET(req) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);
//   const sp = new URL(req.url).searchParams;
//   sp.set('allLocations', '1');
//   sp.delete('location');
//   await dbConnect();
//   const scope = await requireReportScope(session, sp, { allowAllLocations: true });
//   if (!scope.ok) return scope.response;
//   if (!scope.businessId) return json({ error: 'Select a business to run the GST report.' }, 422);
//   const denied = await guard(session, scope.businessId);
//   if (denied) return denied;

//   const business = await Business.findById(scope.businessId).select('gstin').lean();
//   const filter = { businessId: scope.businessId };
//   if (!scope.access?.unrestricted) filter._id = { $in: (scope.locationIds || []).map(String) };
//   const locations = await CompanyLocation.find(filter).select('_id name gstin').sort({ name: 1 }).lean();
//   const groups = new Map();
//   locations.forEach((loc) => {
//     const gstin = String(loc.gstin || business?.gstin || '').trim().toUpperCase();
//     if (!groups.has(gstin)) groups.set(gstin, { gstin, locations: [] });
//     groups.get(gstin).locations.push({ id: String(loc._id), name: loc.name || '' });
//   });
//   return json({ groups: [...groups.values()] });
// }

// export async function POST(req) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);
//   let body;
//   try { body = await req.json(); } catch { return json({ error: 'Send the report rows as JSON.' }, 400); }
//   const sp = new URLSearchParams({ business: String(body.business || ''), allLocations: '1' });
//   await dbConnect();
//   const scope = await requireReportScope(session, sp, { allowAllLocations: true });
//   if (!scope.ok) return scope.response;
//   if (!scope.businessId) return json({ error: 'Select a business to run the GST report.' }, 422);
//   const denied = await guard(session, scope.businessId);
//   if (denied) return denied;
//   if (!Array.isArray(body.sheets)) return json({ error: 'No report rows were sent.' }, 422);

//   let result;
//   try {
//     result = buildGstr1({ gstin: body.gstin, sheets: body.sheets, withFile: !body.check });
//   } catch (err) {
//     return json({ error: err.message || 'Could not build the GSTR-1 workbook.' }, 500);
//   }
//   const errors = result.issues.filter((i) => i.level === 'error');
//   if (body.check) return json({ issues: result.issues });
//   if (errors.length && !body.force) return json({ issues: result.issues }, 422);

//   return new Response(result.buffer, {
//     status: 200,
//     headers: {
//       'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
//       'Content-Disposition': `attachment; filename="${gstr1FileName(body.gstin, body.toDate)}"`,
//       'Cache-Control': 'no-store',
//     },
//   });
// }





import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import { json, requireReportScope } from '@/lib/reports';
import { buildGstr1, gstr1FileName } from '@/lib/gstr1Export';

/* /api/reports/gst-summary/gstr1-excel  (30-12-2026)

   "Download All Excel" on the GST Summary page, written into the official
   GSTR1_Excel_Workbook_Template_V2.2.xlsx so GST Returns Offline Tool V3.2.4
   imports it. Read-only: nothing is saved.

   GET  ?business=           -> the GSTINs of the locations this user may see:
                                { groups: [{ gstin, locations: [{ id, name }] }] }
                                (a location without its own GSTIN uses the business's)
   POST { gstin, fromDate, toDate, sheets: [{ sheet, headers, rows }], check, force }
        check: true  -> { issues } only
        otherwise    -> the .xlsx; with errors and no force -> 422 { issues } */

export const runtime = 'nodejs';

/* extraSheets (01-01-2027): POS / ECOM / WSP sheets added at the end of the
   Download All Excel file. Only plain text/number cells, at most 5 sheets. */
function cleanExtraSheets(list) {
  if (!Array.isArray(list)) return [];
  const cellOf = (v) => (typeof v === 'number' ? (Number.isFinite(v) ? v : '') : (v === null || v === undefined ? '' : String(v)));
  return list.slice(0, 5)
    .filter((s) => s && typeof s.name === 'string' && Array.isArray(s.headers) && Array.isArray(s.rows))
    .map((s) => ({
      name: s.name.replace(/[[\]:*?/\\]/g, '').trim().slice(0, 31),
      headers: s.headers.map(cellOf),
      rows: s.rows.filter(Array.isArray).map((r) => r.map(cellOf)),
    }))
    .filter((s) => s.name);
}

async function guard(session, businessId) {
  const denied = await screenDenialAny({
    session,
    screens: [SCREENS.GST_SUMMARY, SCREENS.GST_REPORT],
    action: PERM.READ,
    businessId,
    label: 'the GST summary',
  });
  return denied ? json({ error: denied.message, code: denied.code }, 403) : null;
}

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);
  const sp = new URL(req.url).searchParams;
  sp.set('allLocations', '1');
  sp.delete('location');
  await dbConnect();
  const scope = await requireReportScope(session, sp, { allowAllLocations: true });
  if (!scope.ok) return scope.response;
  if (!scope.businessId) return json({ error: 'Select a business to run the GST report.' }, 422);
  const denied = await guard(session, scope.businessId);
  if (denied) return denied;

  const business = await Business.findById(scope.businessId).select('gstin').lean();
  const filter = { businessId: scope.businessId };
  if (!scope.access?.unrestricted) filter._id = { $in: (scope.locationIds || []).map(String) };
  const locations = await CompanyLocation.find(filter).select('_id name gstin').sort({ name: 1 }).lean();
  const groups = new Map();
  locations.forEach((loc) => {
    const gstin = String(loc.gstin || business?.gstin || '').trim().toUpperCase();
    if (!groups.has(gstin)) groups.set(gstin, { gstin, locations: [] });
    groups.get(gstin).locations.push({ id: String(loc._id), name: loc.name || '' });
  });
  return json({ groups: [...groups.values()] });
}

export async function POST(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);
  let body;
  try { body = await req.json(); } catch { return json({ error: 'Send the report rows as JSON.' }, 400); }
  const sp = new URLSearchParams({ business: String(body.business || ''), allLocations: '1' });
  await dbConnect();
  const scope = await requireReportScope(session, sp, { allowAllLocations: true });
  if (!scope.ok) return scope.response;
  if (!scope.businessId) return json({ error: 'Select a business to run the GST report.' }, 422);
  const denied = await guard(session, scope.businessId);
  if (denied) return denied;
  if (!Array.isArray(body.sheets)) return json({ error: 'No report rows were sent.' }, 422);

  let result;
  try {
    // result = buildGstr1({ gstin: body.gstin, sheets: body.sheets, withFile: !body.check });
    result = buildGstr1({ gstin: body.gstin, sheets: body.sheets, withFile: !body.check, extraSheets: cleanExtraSheets(body.extraSheets) });
  } catch (err) {
    return json({ error: err.message || 'Could not build the GSTR-1 workbook.' }, 500);
  }
  const errors = result.issues.filter((i) => i.level === 'error');
  if (body.check) return json({ issues: result.issues });
  if (errors.length && !body.force) return json({ issues: result.issues }, 422);

  return new Response(result.buffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${gstr1FileName(body.gstin, body.toDate)}"`,
      'Cache-Control': 'no-store',
    },
  });
}

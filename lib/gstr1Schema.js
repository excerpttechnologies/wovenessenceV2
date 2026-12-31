
import fs from 'fs';
import path from 'path';
import Ajv from 'ajv';

/* read from the project folder at run time (like the GSTR-1 Excel template) */
export const SCHEMA_FILE = path.join('lib', 'gst', 'gstr1-schema-v4.1.json');

/* Validates a GSTR-1 JSON against the official GSTR-1 schema v4.1
   (lib/gst/gstr1-schema-v4.1.json - the government file, unchanged).
   31-12-2026, for "Download All JSON" on the GST Summary page.
   Returns issues { level: 'error', sheet, row, column, message } that name
   the section, the invoice / note / HSN / series, the field and the rule. */

let validate;
function validator() {
  if (!validate) {
    /* strict:false - the government schema mixes keywords (e.g. type next to
       $ref) that Ajv's strict mode refuses; the rules themselves are kept.
       multipleOfPrecision: 0.01 checks on rupee values without float noise. */
    const schema = JSON.parse(fs.readFileSync(path.join(process.cwd(), SCHEMA_FILE), 'utf8'));
    const ajv = new Ajv({ strict: false, allErrors: true, multipleOfPrecision: 6 });
    validate = ajv.compile(schema);
  }
  return validate;
}

const SECTION_NAMES = {
  b2b: 'B2B', b2ba: 'B2BA', b2cl: 'B2CL', b2cla: 'B2CLA', b2cs: 'B2CS', b2csa: 'B2CSA',
  cdnr: 'CDNR', cdnra: 'CDNRA', cdnur: 'CDNUR', cdnura: 'CDNURA', nil: 'NIL', hsn: 'HSN',
  doc_issue: 'DOCS', exp: 'EXP', expa: 'EXPA', at: 'AT', ata: 'ATA', txpd: 'TXPD', txpda: 'TXPDA',
};

/* the record a path points into: invoice / note number, HSN, series, ... */
function recordRef(json, segments) {
  let node = json;
  let ref = '';
  for (const seg of segments) {
    if (node === null || node === undefined) break;
    node = node[seg];
    if (node && typeof node === 'object' && !Array.isArray(node)) {
      if (node.ctin) ref = node.ctin;
      if (node.inum) ref = node.inum;
      if (node.nt_num) ref = node.nt_num;
      if (node.hsn_sc) ref = `HSN ${node.hsn_sc}${node.uqc ? ` ${node.uqc}` : ''}${node.rt !== undefined ? ` @${node.rt}%` : ''}`;
      if (node.from) ref = `${node.from} - ${node.to}`;
      if (node.sply_ty && node.pos) ref = `POS ${node.pos} @${node.rt ?? ''}%`;
    }
  }
  return ref;
}

function expected(err) {
  const p = err.params || {};
  switch (err.keyword) {
    case 'pattern': return `format ${p.pattern}`;
    case 'enum': return (p.allowedValues || []).join(' / ');
    case 'type': return p.type;
    case 'required': return `field "${p.missingProperty}"`;
    case 'additionalProperties': return `no field "${p.additionalProperty}"`;
    case 'multipleOf': return 'at most 2 decimals';
    case 'maximum': return `at most ${p.limit}`;
    case 'minimum': return `at least ${p.limit}`;
    case 'maxLength': return `at most ${p.limit} characters`;
    case 'minLength': return `at least ${p.limit} characters`;
    case 'minItems': return `at least ${p.limit} item(s)`;
    default: return '';
  }
}

export function validateGstr1Json(json) {
  const run = validator();
  if (run(json)) return [];
  /* anyOf: each record may match the normal shape or the delete ("flag: D")
     shape. Errors from the delete shape and the anyOf summary only add noise,
     so they are dropped when an error from the normal shape explains it. */
  const all = run.errors || [];
  let errors = all.filter((e) => e.keyword !== 'anyOf' && !/\/anyOf\/[1-9]/.test(e.schemaPath));
  if (!errors.length) errors = all;
  const seen = new Set();
  return errors.map((err) => {
    const segments = err.instancePath.split('/').filter(Boolean);
    const section = segments[0] || '';
    const field = err.keyword === 'required' ? err.params.missingProperty
      : err.keyword === 'additionalProperties' ? err.params.additionalProperty
        : segments[segments.length - 1] || '(root)';
    const value = segments.reduce((n, s) => (n === null || n === undefined ? n : n[s]), json);
    const shown = value !== undefined && typeof value !== 'object' ? ` (value: ${JSON.stringify(value)})` : '';
    const exp = expected(err);
    const issue = {
      level: 'error',
      sheet: SECTION_NAMES[section] || section || 'ROOT',
      row: recordRef(json, segments),
      column: String(field),
      message: `Schema: ${err.message}${shown}.${exp ? ` Expected: ${exp}` : ''} [${err.instancePath || '/'}]`,
    };
    const key = `${issue.sheet}|${issue.row}|${issue.column}|${err.keyword}`;
    if (seen.has(key)) return null;
    seen.add(key);
    return issue;
  }).filter(Boolean);
}

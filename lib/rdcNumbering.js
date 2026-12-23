import DocSetup from '@/models/DocSetup';
import CompanyLocation from '@/models/CompanyLocation';
import Business from '@/models/Business';
import StoreDeliveryChallan from '@/models/StoreDeliveryChallan';
import { nextDocNumber, nextSeriesNumber } from '@/lib/docnumber';

const KNOWN_BRANCH_TOKENS = [
  { pattern: /\bWAREHOUSE\b|\bW\/H\b|\bWH\b/i, code: 'WH' },
  { pattern: /\bHSR\b/i, code: 'HSR' },
  { pattern: /\bJAYANAGAR\b|\bJNR\b/i, code: 'JNR' },
  { pattern: /\bRR\s*NAGAR\b|\bRRN\b|\bOM\s*SHREE\b|\bOMSHREE\b/i, code: 'RRN' },
  { pattern: /\bSUVARNA\b|\bSF\b/i, code: 'SF' },
];

/**
 * Derive a clean short branch code from CompanyLocation / Business metadata
 * without hardcoding database IDs.
 */
export function deriveBranchShortCode(location, business) {
  const configured = String(location?.shortCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (configured) return configured.slice(0, 6);

  const sources = [
    String(location?.name || ''),
    String(business?.businessPrintName || ''),
    String(business?.name || ''),
  ];
  for (const text of sources) {
    if (!text) continue;
    for (const { pattern, code } of KNOWN_BRANCH_TOKENS) {
      if (pattern.test(text)) return code;
    }
  }

  // Generic fallback: alphanumeric uppercase initials from location name
  const cleaned = String(location?.name || business?.businessPrintName || business?.name || 'LOC')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return words.map((w) => w[0]).join('').slice(0, 4);
  }
  return (words[0] || 'LOC').slice(0, 4);
}

/**
 * Extract the 2-digit financial year start code (e.g. "2026-2027" -> "26").
 */
export function finYearShortCode(finYear = '', date = new Date()) {
  const match = String(finYear || '').match(/(\d{4})/);
  if (match) return match[1].slice(-2);
  const d = new Date(date);
  const y = Number.isNaN(d.getTime()) ? new Date().getFullYear() : d.getFullYear();
  const m = Number.isNaN(d.getTime()) ? new Date().getMonth() : d.getMonth();
  const startYear = m >= 3 ? y : y - 1;
  return String(startYear).slice(-2);
}

/**
 * Compute the RDC prefix for an issuing location and financial year.
 * Example: HSR + 2026-2027 -> "RDCHSR/26/"
 */
export function rdcSeriesPrefix(location, business, finYear = '', date = new Date()) {
  const branchCode = deriveBranchShortCode(location, business);
  const yy = finYearShortCode(finYear, date);
  return `RDC${branchCode}/${yy}/`;
}

/**
 * Atomically issue the next location-wise, financial-year-wise RDC number.
 * Honours DocSetup ("Return Delivery Challan") if configured for this branch,
 * otherwise uses the location-wise atomic series RDC<CODE>/<YY>/0001.
 */
export async function nextRdcNumber({ businessId, locationId, finYear = '', dcDate = new Date() }, session = null) {
  const hasSetup = await DocSetup.exists({
    documentType: 'Return Delivery Challan',
    status: { $ne: false },
    $or: [{ businessId }, { companyId: businessId }],
    locationId,
    ...(finYear ? { finYear } : {}),
  }).session(session || null);

  if (hasSetup) {
    const dcNo = await nextDocNumber(StoreDeliveryChallan, 'dcNo', 'Return Delivery Challan', {
      businessId,
      locationId,
      finYear,
    }, session);
    return { dcNo, prefix: dcNo.replace(/\d+$/, '') };
  }

  const [loc, biz] = await Promise.all([
    CompanyLocation.findById(locationId).select('name shortCode businessId').session(session || null).lean(),
    Business.findById(businessId).select('name businessPrintName').session(session || null).lean(),
  ]);
  const prefix = rdcSeriesPrefix(loc, biz, finYear, dcDate);
  const dcNo = await nextSeriesNumber(StoreDeliveryChallan, 'dcNo', prefix, {
    scope: { businessId, locationId, finYear: finYear || '' },
    pad: 4,
  }, session);
  return { dcNo, prefix };
}

import { gstzenConfig, sandboxGstinProblem } from './config.js';

const invoicePath = '/~gstzen/a/post-einvoice-data/einvoice-json/';
const operations = {
  ping: [invoicePath + 'version/', 'GET'],
  invoice: [invoicePath, 'POST'],
  cancelInvoice: [invoicePath + 'cancel/', 'POST'],
  ewbByInvoice: [invoicePath + 'genewb/', 'POST'],
  cancelLinkedEwb: [invoicePath + 'cancelewb/', 'POST'],
  standaloneEwb: ['/~gstzen/a/ewbapi/generate/', 'POST', true],
  getEwb: ['/~gstzen/a/ewbapi/getewb/', 'POST', true],
};

export class GstzenError extends Error {
  constructor(message, kind = 'FAILED', code = '') {
    super(message);
    this.kind = kind;
    this.code = String(code);
  }
}

function credentials(sellerGstin, { readOnly = false } = {}) {
  const config = gstzenConfig();
  if ((!readOnly && !config.enabled) || !config.token || !['sandbox', 'production'].includes(config.environment)) {
    throw new GstzenError('GSTZen is disabled or its account token is missing.');
  }
  if (config.environment === 'production' && !config.enabled) throw new GstzenError('GSTZen production is disabled.');
  const sandboxProblem = sandboxGstinProblem(config, sellerGstin);
  if (sandboxProblem) throw new GstzenError(sandboxProblem);
  if (sellerGstin && config.environment === 'production' && config.sandboxGstins.has(sellerGstin)) {
    throw new GstzenError('Seller GSTIN does not match the configured GSTZen environment.');
  }
  return config;
}

export async function gstzenRequest(operation, { data, sellerGstin } = {}) {
  const [path, method, gstinHeader] = operations[operation];
  const readOnly = operation === 'ping' || operation === 'getEwb';
  const config = credentials(sellerGstin, { readOnly });
  const sandboxProblem = !readOnly && sandboxGstinProblem(config, sellerGstin, data?.BuyerDtls?.Gstin || data?.toGstin);
  if (sandboxProblem) throw new GstzenError(sandboxProblem);
  const headers = { Token: config.token, 'Content-Type': 'application/json' };
  if (gstinHeader) headers.gstin = sellerGstin;
  let response;
  let result;
  try {
    response = await fetch(new URL(path, config.baseUrl), {
      method, headers, redirect: 'error', signal: AbortSignal.timeout(config.timeout),
      ...(method === 'POST' ? { body: JSON.stringify(data) } : {}),
    });
    result = await response.json().catch(() => null);
  } catch {
    throw new GstzenError('GSTZen did not return a complete response.', readOnly ? 'FAILED' : 'RECONCILIATION_REQUIRED');
  }
  if (response.status === 429) throw new GstzenError('GSTZen rate limit reached.', 'RETRY', 429);
  if (response.status >= 500 || (response.ok && !result)) {
    throw new GstzenError('GSTZen returned an inconclusive response.', readOnly ? 'FAILED' : 'RECONCILIATION_REQUIRED', response.status);
  }
  if (!response.ok) throw new GstzenError('GSTZen rejected the request (HTTP ' + response.status + ').', 'FAILED', response.status);
  return result;
}

export function providerRejection(result) {
  const message = typeof result.message === 'string' ? result.message.replace(/[\x00-\x1f]/g, ' ').slice(0, 350) : 'GSTZen did not confirm the operation.';
  const duplicate = /duplicate|already (?:generated|registered|exists)/i.test(message);
  return new GstzenError(message, duplicate ? 'RECONCILIATION_REQUIRED' : 'FAILED');
}

export async function fetchEwayBillPdf(path, sellerGstin, environment) {
  const config = credentials(sellerGstin, { readOnly: true });
  if (environment !== config.environment) throw new GstzenError('The E-Way Bill belongs to a different environment.');
  const url = new URL(path, config.baseUrl);
  const pdfPath = /^\/~[\w-]+\/a\/(?:eway-bill|einvoice-ewaybill-pdf|invoices)\/[a-f0-9-]{36}\/ewb\/\.pdf\/?$/i;
  if (url.origin !== config.baseUrl.origin || !pdfPath.test(url.pathname) || url.username || url.password) {
    throw new GstzenError('GSTZen returned an invalid E-Way Bill PDF path.');
  }
  const signal = AbortSignal.timeout(config.timeout);
  let response = await fetch(url, { headers: { Token: config.token }, redirect: 'manual', signal });
  if (response.status === 302 && response.headers.get('location')) {
    const storage = new URL(response.headers.get('location'), url);
    if (storage.origin !== 'https://gstzen-temporary-production.s3.ap-south-1.amazonaws.com'
      || !/^\/pdf\/\d{4}-\d{2}-\d{2}\/[a-f0-9-]{36}\/[\w-]+\/[\w.%+-]+\.pdf$/i.test(storage.pathname)
      || storage.username || storage.password) {
      throw new GstzenError('GSTZen returned an unrecognized PDF download URL.');
    }
    // GSTZen supplies a signed storage URL. Forward only the URL, without the account token.
    response = await fetch(storage, { redirect: 'error', signal });
  }
  if (!response.ok || !response.headers.get('content-type')?.includes('application/pdf')) {
    throw new GstzenError('GSTZen did not return an authorized PDF.');
  }
  return response.body;
}

import { normalizeGstin } from '../gstin.js';

const enabled = (name, fallback = false) => (process.env[name] ?? String(fallback)) === 'true';
const gstins = () => new Set((process.env.GSTZEN_SANDBOX_GSTINS || '').split(',').map(normalizeGstin).filter(Boolean));

export function sandboxGstinProblem(config, sellerGstin, buyerGstin) {
  if (config.environment !== 'sandbox') return '';
  const seller = normalizeGstin(sellerGstin);
  const buyer = normalizeGstin(buyerGstin);
  if (seller && !config.sandboxGstins.has(seller)) return 'Seller GSTIN does not belong to the configured GSTZen sandbox test set.';
  if (buyer && buyer !== 'URP' && !config.sandboxGstins.has(buyer)) return 'Buyer GSTIN does not belong to the configured GSTZen sandbox test set.';
  return '';
}

export function gstzenConfig() {
  const environment = process.env.GSTZEN_ENV || 'sandbox';
  const production = environment === 'production';
  const token = (production ? process.env.GSTZEN_PRODUCTION_API_TOKEN : process.env.GSTZEN_API_TOKEN)?.trim();
  const baseUrl = new URL(process.env.GSTZEN_BASE_URL || 'https://my.gstzen.in');
  if (baseUrl.href !== 'https://my.gstzen.in/') throw new Error('GSTZen base URL must be https://my.gstzen.in.');
  return {
    baseUrl,
    environment,
    enabled: enabled('GSTZEN_ENABLED') && (environment === 'sandbox' || (production && enabled('GSTZEN_PRODUCTION_ENABLED'))),
    token,
    autoEinvoice: enabled('GSTZEN_AUTO_EINVOICE', true),
    autoEwayBill: enabled('GSTZEN_AUTO_EWAYBILL', true),
    sandboxGstins: gstins(),
    timeout: Math.min(60000, Math.max(1000, Number(process.env.GSTZEN_TIMEOUT_MS) || 30000)),
    maxRetries: Math.min(10, Math.max(0, Number(process.env.GSTZEN_MAX_RETRIES ?? 3) || 0)),
  };
}

// An ERP endpoint must have a cashier-safe response before it can be used from
// a cashier session. The individual handlers still check permissions and scope.
const readRoutes = [
  /^\/api\/(my-permissions|options|cities|pincode|payment-method|pos-setting|pos-footer-template|releases)$/,
  /^\/api\/(pos-counter|cash-register|customer)(\/[a-f0-9]{24})?$/i,
  /^\/api\/(sell-pos|sell-pos-return|pos-hold)(\/[a-f0-9]{24})?$/i,
  /^\/api\/(sell-pos\/(recent|last)|sell-pos-return\/lookup|loyalty)$/,
  /^\/api\/(inventory-barcode-list|item|notifications)$/,
  /^\/api\/item\/[a-f0-9]{24}\/detail$/i,
  /^\/api\/is-delivery-challan(\/(received|item-lookup|[a-f0-9]{24}))?$/i,
  /^\/api\/is-dc-return(\/[a-f0-9]{24})?$/i,
  /^\/api\/is-purchase-return(\/[a-f0-9]{24})?$/i,
  /^\/api\/is-purchases(\/[a-f0-9]{24})?$/i,
  /^\/api\/is-sales-invoice(\/[a-f0-9]{24})?$/i,
  /^\/api\/is-sales-return(\/[a-f0-9]{24})?$/i,
  /^\/api\/stock-transfer\/[a-f0-9]{24}(\/challan)?$/i,
  /^\/api\/reports\/(pos-summary|pos-report|pos-credit-note|day-end-report(\/detail)?|stock-summary|item-stock|master-stock-report|stock-gallery)$/,
  /^\/api\/files\/.+$/,
];
const postRoutes = [
  /^\/api\/(auth\/logout|barcode\/scan|cash-register|customer|pos-hold|sell-pos|sell-pos-return)$/,
  /^\/api\/(invoice-email|invoice-whatsapp|invoice-share|notifications\/pos-stock|export\/full|user-activity)$/,
  /^\/api\/loyalty\/otp\/(send|verify)$/,
  /^\/api\/is-delivery-challan\/[a-f0-9]{24}\/(accept|reject)$/i,
  /^\/api\/(is-delivery-challan|is-dc-return|is-purchase-return|is-sales-invoice|is-sales-return)$/,
];
const optionRefs = new Set([
  'business', 'companylocations', 'stockpoint', 'contact-type-customer', 'customer',
  'salesperson', 'poscounter', 'paymentmethod', 'hsn', 'tax', 'uom', 'product/group', 'product/group-parent', 'item', 'item-code',
]);

export function cashierOptionAllowed(ref) {
  return optionRefs.has(ref);
}

export function cashierApiAllowed(path, method) {
  if (path === '/api/auth/me') return method === 'GET';
  if (method === 'GET' || method === 'HEAD') return readRoutes.some(pattern => pattern.test(path));
  if (method === 'POST' && /^\/api\/sell-pos\/[a-f0-9]{24}$/i.test(path)) return true;
  if (method === 'POST') return postRoutes.some(pattern => pattern.test(path));
  if (method === 'PUT' && /^\/api\/sell-pos\/[a-f0-9]{24}$/i.test(path)) return true;
  if (method === 'PUT' || method === 'PATCH') return /^\/api\/(cash-register|is-delivery-challan)\/[a-f0-9]{24}$/i.test(path);
  return method === 'DELETE' && /^\/api\/(pos-hold|is-dc-return|is-delivery-challan)\/[a-f0-9]{24}$/i.test(path);
}

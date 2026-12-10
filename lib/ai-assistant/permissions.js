import { ACTIONS, SCREENS, screenDenial } from '@/lib/screenPermission';
import { ScopeError } from './scope';

const sales = [SCREENS.SALES_REPORT, SCREENS.POS_REPORT, SCREENS.POS_CREDIT_NOTE];
const inventory = [SCREENS.ITEM_STOCK, SCREENS.STOCK_SUMMARY];
const purchases = [SCREENS.GRC, SCREENS.SUPPLIER_BILL_REPORT];
const balances = [SCREENS.CUSTOMER_OUTSTANDING, SCREENS.SUPPLIER_OUTSTANDING_REPORT];
const storefront = ['/admin/ecommerce/orders'];
const reports = {
  getPosReport: [SCREENS.POS_REPORT],
  getSalesSummary: [...sales, ...storefront],
  getSalesByBranch: [...sales, ...storefront],
  getSalesByChannel: [...sales, ...storefront],
  getTopSellingProducts: [...sales, ...storefront],
  getInventorySummary: inventory,
  getLowStockProducts: [...inventory, SCREENS.POS_REPORT],
  getProductPerformance: [...sales, ...storefront, ...inventory],
  getPurchaseSummary: purchases,
  getOutstandingBalances: balances,
  getCustomerAnalytics: [...sales, ...storefront, SCREENS.CUSTOMER_REPORT],
  getEcommerceOrderSummary: [...storefront, SCREENS.POS_REPORT, SCREENS.SALES_REPORT],
  getWebsiteAnalytics: ['/admin/ecommerce/website-analytics'],
  generateBusinessReport: [...sales, ...storefront, ...inventory, ...purchases, ...balances],
  getSalesReturnsAnalysis: sales,
  getGstSummary: [SCREENS.GST_REPORT],
  getSupplierPerformance: [...purchases, ...inventory],
  getStockMovement: [SCREENS.STOCK_MOVEMENT],
};
const collectionScreens = {
  posinvoice: [SCREENS.POS_REPORT],
  salesinvoice: [SCREENS.SALES_REPORT],
  posreturn: [SCREENS.POS_CREDIT_NOTE],
  salesreturn: [SCREENS.SALES_REPORT],
  purchaseinvoice: purchases,
  grc: [SCREENS.GRC],
  grt: [SCREENS.GRT],
  voucher: [SCREENS.RECEIPT_VOUCHER_REPORT, SCREENS.PAYMENT_VOUCHER_REPORT, SCREENS.JOURNAL_VOUCHER_REPORT],
  stockmovement: [SCREENS.STOCK_MOVEMENT],
  barcodelabel: [SCREENS.BARCODE_REPORT, ...inventory],
  customer: [SCREENS.CUSTOMER_REPORT],
  supplier: [SCREENS.SUPPLIER_SUMMARY_REPORT],
  item: [SCREENS.ITEM],
};

export function sourceAuthorizer(session) {
  const checks = new Map();
  return async (name, args, filters) => {
    const screens = name === 'queryERPData' ? collectionScreens[args.collection] : reports[name];
    if (!Array.isArray(screens) || !filters.businessIds.length) {
      throw new ScopeError(403, 'No report permission is defined for this source.', 'SOURCE_PERMISSION');
    }
    for (const businessId of filters.businessIds) {
      for (const screen of new Set([SCREENS.AI_ASSISTANT, ...screens])) {
        if (storefront.includes(screen) && !filters.includesWebsite && name !== 'getEcommerceOrderSummary') continue;
        const key = JSON.stringify([businessId, screen]);
        if (!checks.has(key)) {
          checks.set(key, screenDenial({ session, businessId, screen, action: ACTIONS.READ }));
        }
        if (await checks.get(key)) {
          throw new ScopeError(403, 'A source report is outside your permissions for this company.', 'SOURCE_PERMISSION');
        }
      }
    }
  };
}

import { indiaDate, savedInvoiceLines, validGstin } from './buildINV01.js';

export function invoiceEligibility(invoice, { seller, buyer, registration, dispatch, ship }) {
  const date = invoice.invoiceDate || invoice.createdAt;
  const [day, month, year] = indiaDate(date).split('/').map(Number);
  const [todayDay, todayMonth, todayYear] = indiaDate(new Date()).split('/').map(Number);
  const age = (Date.UTC(todayYear, todayMonth - 1, todayDay) - Date.UTC(year, month - 1, day)) / 86400000;
  const sameRegistration = seller.gstin === buyer.gstin;
  const turnover = registration.turnoverCrore;
  const required = !sameRegistration && Boolean(buyer.gstin) && !registration.exemptEinvoice && turnover > 5;
  const dispatchState = dispatch?.stateCode || seller.stateCode || seller.gstin.slice(0, 2);
  const destinationState = ship?.stateCode || (!ship ? buyer.stateCode : '');
  const interstate = Boolean(dispatchState && destinationState && dispatchState !== destinationState);
  const movement = Boolean(invoice.toLocationId || invoice.deliveryChallanIds?.length || invoice.deliveryChallanNo);
  const value = Number(invoice.netValue) - Number(invoice.roundOff || 0) - Number(invoice.payableRounding || 0);
  // Intra-state exemptions/thresholds depend on the dispatch state. Karnataka
  // uses the standard threshold for the ordinary movement of taxable goods here.
  const standardMovement = interstate || (dispatchState === '29' && destinationState === '29');
  const items = savedInvoiceLines(invoice.items);
  const taxableGoods = items.length && items.every(line => Number(line.gstPct) > 0);
  const ewbReview = movement && value > 50000 && (!standardMovement || !taxableGoods || sameRegistration);
  return {
    required,
    ewbRequired: movement && standardMovement && taxableGoods && !sameRegistration && value > 50000,
    ewbReview,
    year: month >= 4 ? year : year - 1,
    invoiceError: !validGstin(seller.gstin) ? 'Seller GSTIN is invalid.'
      : buyer.gstin && !validGstin(buyer.gstin) ? 'Buyer GSTIN is invalid.'
        : turnover == null && buyer.gstin && !sameRegistration && !registration.exemptEinvoice ? 'Configure the GST registration turnover.'
          : age < 0 || (required && turnover >= 10 && age >= 30) ? 'Invoice date is outside the reporting window.' : '',
  };
}

'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import BarcodeSvg from '@/components/BarcodeSvg';
import Icon from '@/components/Icon';
import { uomTypeOf } from '@/lib/barcodeUnits';
import { round2 as r2 } from '@/lib/posRounding';
import { posLinePricing } from '@/lib/posPricing';
import { returnInvoiceTax } from '@/lib/posReturnInvoice';
import { isPosCreditMode } from '@/lib/posFinancials';
/* the logo is read straight from bill-template/ at the project root - an
   import, so Next bundles it; nothing is copied into public/ */
import logoFile from '@/bill-template/posinvoice-temp.png';

const LOGO = logoFile.src || logoFile;
/* Woven Essence logo is NOT printed for Suvarna Fabrics; every other
   company keeps it. Matched on the seller / business name. */
const showLogoFor = (name) => !/suvarna/i.test(String(name || ''));
const TAGLINE = 'TRADITION | FABRICS | TIMELESS YOU';
const THANK_YOU = '!! Thank you for your purchase, YOU MAKE OUR DAY !!';

const POS = '/admin/transaction/sell/pos';
const LIST = '/admin/transaction/sell/pos-return';
/* THREE PAPER SIZES, as on the POS sale invoice: the 80 mm thermal receipt
   and a full-page return invoice on A5 or A4. The sheet is drawn at the
   paper's own width with the margin as padding, so the screen shows the page
   as it prints. */
const FORMATS = [
  { k: 'receipt', label: 'Receipt 80mm' },
  { k: 'a5', label: 'A5' },
  { k: 'a4', label: 'A4' },
];
const PAPER = {
  a4: { name: 'A4', w: 210, h: 297, pad: 10, font: 11.5 },
  a5: { name: 'A5', w: 148, h: 210, pad: 7, font: 9 },
};
const FORMAT_KEY = 'posPrintFormat';

/* Indian grouping, two places - 18,485.00 */
const inr = (v) => Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const lineMoney = (v) => Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const qtyText = (v) => String(r2(v));
const hasValue = (value) => value != null && value !== '';
const savedAmount = (value) => (hasValue(value) && Number.isFinite(Number(value)) ? Number(value) : null);

/* what a returned line is worth - netAmount is written on save, lineTotal is
   the till's own figure, and rsp x qty is the last resort */
const lineQty = (item) => Math.abs(Number(item?.qty || 0));
const lineNet = (item) => {
  const stored = savedAmount(item?.netAmount ?? item?.lineTotal);
  return stored !== null ? Math.abs(stored) : Math.abs(posLinePricing(item).netAmount);
};
const lineRsp = (item) => Math.abs(posLinePricing(item).rate);
const lineDisc = (item) => {
  const gross = r2(lineRsp(item) * lineQty(item));
  return Math.max(0, r2(gross - lineNet(item)));
};
const lineTax = (item) => {
  const stored = savedAmount(item?.taxAmount);
  if (stored !== null) return Math.abs(stored);
  const net = lineNet(item);
  return net - net / (1 + Number(item?.gst || 0) / 100);
};
const kindOf = (item) => {
  const stored = String(item?.uomType || '').trim().toUpperCase();
  return stored === 'PC' || stored === 'MTR' ? stored : uomTypeOf(item.uom);
};

/* One model feeds the receipt, the A5 / A4 sheet and the on-screen preview,
   so the three can never show different figures. Everything is read from the
   stored return and the print payload the API returns - nothing is written
   back and no customer balance is touched. */
function buildModel(doc, print) {
  const info = print || {};
  const items = Array.isArray(doc.items) ? doc.items : [];

  const netSum = r2(items.reduce((a, it) => a + lineNet(it), 0));
  const rspSum = r2(items.reduce((a, it) => a + r2(lineRsp(it) * lineQty(it)), 0));
  const discSum = r2(Math.max(0, rspSum - netSum));
  const pcs = r2(items.filter((it) => kindOf(it) === 'PC').reduce((a, it) => a + lineQty(it), 0));
  const mtr = r2(items.filter((it) => kindOf(it) === 'MTR').reduce((a, it) => a + lineQty(it), 0));

  const tax = returnInvoiceTax(doc);
  const itemTaxSum = r2(items.reduce((a, it) => a + lineTax(it), 0));
  const taxable = tax.totals.taxable != null ? r2(tax.totals.taxable) : r2(netSum - itemTaxSum);
  const taxSum = tax.totals.tax != null ? r2(tax.totals.tax) : itemTaxSum;
  const cgst = tax.totals.cgst != null ? r2(tax.totals.cgst) : r2(taxSum / 2);
  const sgst = tax.totals.sgst != null ? r2(tax.totals.sgst) : r2(taxSum - cgst);
  const igst = tax.totals.igst != null ? r2(tax.totals.igst) : 0;
  const netAmount = doc.totalAmount != null ? r2(doc.totalAmount) : netSum;
  const roundOff = r2(netAmount - taxable - taxSum);

  const hsnRows = tax.rows.map((row) => {
    const rowCgst = row.cgst != null ? r2(row.cgst) : 0;
    const rowSgst = row.sgst != null ? r2(row.sgst) : 0;
    const rowIgst = row.igst != null ? r2(row.igst) : 0;
    const rowTax = row.tax != null ? r2(row.tax) : r2(rowCgst + rowSgst + rowIgst);
    return {
      key: row.key,
      hsn: row.hsn || '-',
      rate: row.rate,
      interstate: Boolean(row.interstate) || rowIgst > 0,
      taxable: row.taxable != null ? r2(row.taxable) : null,
      cgst: rowCgst,
      sgst: rowSgst,
      igst: rowIgst,
      tax: rowTax,
    };
  });

  const when = doc.date || doc.createdAt || null;
  const parsed = when ? new Date(when) : null;
  const validWhen = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
  const dateText = info.returnDate || (validWhen
    ? validWhen.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' })
    : '-');
  const timeText = info.returnTime || (validWhen
    ? validWhen.toLocaleTimeString('en-IN', {
      hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata',
    }).toUpperCase()
    : '-');

  /* Refund settlement - the same stored figures the API computed for the
     View screen: the return's own refund rows (or the legacy mode + amount)
     grouped by method, exchange credit and customer credit kept apart. */
  const summary = doc.refundSummary || {};
  const creditMode = summary.creditMode ?? isPosCreditMode(doc.refundMode);
  const refundRows = (Array.isArray(doc.refundPayments) ? doc.refundPayments : [])
    .filter((row) => row && Number(row.amount || 0) > 0);
  const fallbackRefund = !creditMode ? r2(doc.refundAmount) : 0;
  const methodRows = refundRows.length
    ? refundRows
    : (fallbackRefund > 0
      ? [{ method: String(doc.refundMode || 'Cash').trim() || 'Cash', amount: fallbackRefund }]
      : []);
  let cashRefund = 0;
  let upiCardRefund = 0;
  const otherRefunds = new Map();
  methodRows.forEach((row) => {
    const method = String(row.method || 'Other').trim() || 'Other';
    const amount = Number(row.amount || 0);
    if (/cash/i.test(method)) cashRefund += amount;
    else if (/(upi|card|gpay|phonepe|paytm)/i.test(method)) upiCardRefund += amount;
    else otherRefunds.set(method, (otherRefunds.get(method) || 0) + amount);
  });
  const otherRefundRows = [...otherRefunds.entries()]
    .map(([method, amount]) => [method.toUpperCase() + ' REFUND', r2(amount)])
    .filter(([, amount]) => amount > 0);

  const refundedAmount = r2(summary.refundedAmount ?? fallbackRefund);
  const customerCredit = r2(summary.customerCreditAmount ?? doc.customerCreditAmount ?? 0);
  const exchangeAdjustment = r2(summary.exchangeAdjustmentAmount ?? 0);
  const remainingRefund = r2(summary.remainingRefund ?? 0);
  const refundStatus = String(summary.refundStatus || doc.paymentStatus || '');

  /* Loyalty snapshot stored on the return (never recalculated here). */
  const rawLoyalty = info.loyalty || doc.loyalty || {};
  const loyalty = {
    pointsReturned: Math.max(0, Math.floor(Number(rawLoyalty.pointsReturned ?? doc.loyaltyPointsReturned) || 0)),
    pointsRestored: Math.max(0, Math.floor(Number(rawLoyalty.pointsRestored ?? doc.loyaltyPointsRestored) || 0)),
    originalPointsEarned: Math.max(0, Math.floor(Number(rawLoyalty.originalPointsEarned) || 0)),
    exchangePointsEarned: Math.max(0, Math.floor(Number(rawLoyalty.exchangePointsEarned) || 0)),
  };

  return {
    info,
    items,
    netSum, rspSum, discSum, pcs, mtr,
    taxable, taxSum, cgst, sgst, igst, netAmount, roundOff, hsnRows,
    dateText, timeText,
    cashRefund: r2(cashRefund),
    upiCardRefund: r2(upiCardRefund),
    otherRefundRows,
    refundedAmount, customerCredit, exchangeAdjustment, remainingRefund, refundStatus,
    loyalty,
  };
}

const showReturnedLoyalty = (loyalty) => loyalty.pointsReturned > 0 || loyalty.originalPointsEarned > 0;

function ReturnReceipt({ doc, m, footerTpl = null }) {
  const info = m.info;
  const customerName = info.customerName || doc.customerName || 'Walk-in Customer';
  const customerContact = info.customerContact || doc.customerContact || '';
  const address = info.customerAddress || doc.customerAddress || '';
  const reason = info.reason || doc.reason || '';
  const processedBy = info.processedBy || doc.processedBy || '';
  const parentInvoice = info.parentInvoice || doc.parentInvoice || '-';
  const Rule = () => <div className="my-1 border-t border-dashed border-black" />;

  return (
    <main className="pos-return-receipt w-[80mm] bg-white px-2 py-3 text-[10.5px] leading-snug text-black shadow print:shadow-none">
      {/* ------------------------------------------------ letterhead -- */}
      <div className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {showLogoFor(info.businessName) && <img src={LOGO} alt={info.businessName || 'Logo'} className="mx-auto mb-1 w-[62mm]" />}
        <div className="text-[8.5px] tracking-[0.15em]">{TAGLINE}</div>
        <div className="mt-1 text-[12px] font-bold">{info.businessName || ''}</div>
        {(info.address || info.locationName) && <div>{info.address || info.locationName}</div>}
        {info.phone && <div>Ph: {info.phone}</div>}
        {info.gstin && <div className="font-bold">GSTIN: {info.gstin}</div>}
        <div className="mt-1 text-[14px] font-bold">POS RETURN INVOICE</div>
      </div>

      {/* ------------------------------------------- bill particulars -- */}
      <div className="mt-1 grid grid-cols-2 gap-x-2">
        <div>SP: {info.salesPerson || '-'}</div>
        <div className="text-right">Ret #: <b>{doc.invoiceNo || '-'}</b></div>
        <div>Counter: {info.counterName || '-'}</div>
        <div className="text-right">Date: {m.dateText}</div>
        <div>Orig Inv: {parentInvoice}</div>
        <div className="text-right">Time: {m.timeText}</div>
      </div>
      <div className="mt-1">
        <div>Customer: {customerName}{customerContact ? ' (' + customerContact + ')' : ''}</div>
        {address && <div>Address: {address}</div>}
        {reason && <div>Reason: {reason}</div>}
        {processedBy && <div>Processed By: {processedBy}</div>}
      </div>

      {/* ------------------------------------------------------ items -- */}
      <Rule />
      <div className="grid grid-cols-[6mm_1fr_9mm_15mm] font-bold">
        <span>Sl.</span><span>Description</span><span className="text-right">GST</span><span className="text-right">HSN</span>
      </div>
      <div className="grid grid-cols-[9mm_1fr_13mm_9mm_16mm] font-bold">
        <span>Qty</span><span>Bar Code</span><span className="text-right">RSP</span><span className="text-right">Disc%</span><span className="text-right">Net Amt</span>
      </div>
      <Rule />
      {m.items.map((it, i) => (
        <div key={i} className="mb-1">
          <div className="grid grid-cols-[6mm_1fr_9mm_15mm]">
            <span>{i + 1}</span>
            <span className="break-words font-semibold">{it.description || it.itemName || it.name || it.itemCode || '-'}</span>
            <span className="text-right">{r2(it.gst)}%</span>
            <span className="text-right">{it.hsn || '-'}</span>
          </div>
          <div className="grid grid-cols-[9mm_1fr_13mm_9mm_16mm]">
            <span>{qtyText(lineQty(it))}</span>
            <span className="break-all">{it.barcodeNo || it.barcode || '-'}</span>
            <span className="text-right">{lineMoney(lineRsp(it))}</span>
            <span className="text-right">{r2(it.discountPct)}</span>
            <span className="text-right">{lineMoney(lineNet(it))}</span>
          </div>
        </div>
      ))}
      <Rule />
      {/* same columns as the Qty / Bar Code / RSP / Disc% / Net Amt line,
          so the RSP total, the discount amount and the net total sit
          under their headings */}
      <div className="grid grid-cols-[9mm_1fr_13mm_9mm_16mm] font-bold">
        <span className="col-span-2">Totals &nbsp; Pc(s) {qtyText(m.pcs)} &nbsp; Mtr {qtyText(m.mtr)}</span>
        <span className="whitespace-nowrap text-right">{lineMoney(m.rspSum)}</span>
        <span className="whitespace-nowrap text-right">{lineMoney(m.discSum)}</span>
        <span className="whitespace-nowrap text-right">{lineMoney(m.netSum)}</span>
      </div>
      {/* captions, because the figure under Disc% here is an AMOUNT */}
      <div className="grid grid-cols-[9mm_1fr_13mm_9mm_16mm] whitespace-nowrap text-[8px]">
        <span className="col-span-2" />
        <span className="text-right">RSP</span>
        <span className="text-right">Disc Amt</span>
        <span className="text-right">Net Amt</span>
      </div>
      <Rule />

      {/* ------------------------------- refund modes | tax figures -- */}
      <div className="grid grid-cols-2 gap-x-3">
        <div>
          <div className="font-bold">REFUND PAYMENT MODE:</div>
          {m.cashRefund > 0 && <div className="flex justify-between gap-1"><span>CASH REFUND</span><span>{inr(m.cashRefund)}</span></div>}
          {m.upiCardRefund > 0 && <div className="flex justify-between gap-1"><span>UPI/CARD REFUND</span><span>{inr(m.upiCardRefund)}</span></div>}
          {m.otherRefundRows.map(([label, amount]) => (
            <div key={label} className="flex justify-between gap-1"><span className="truncate">{label}</span><span>{inr(amount)}</span></div>
          ))}
          {m.exchangeAdjustment > 0 && <div className="flex justify-between gap-1"><span>EXCHANGE CREDIT</span><span>{inr(m.exchangeAdjustment)}</span></div>}
          {m.customerCredit > 0 && <div className="flex justify-between gap-1"><span>CUSTOMER CREDIT</span><span>{inr(m.customerCredit)}</span></div>}
          <div className="flex justify-between gap-1 border-t border-black font-bold"><span>Total Return Amt</span><span>{inr(m.netAmount)}</span></div>
          <div className="flex justify-between gap-1"><span>Actual Refunded</span><span>{inr(m.refundedAmount)}</span></div>
          {m.remainingRefund > 0 && <div className="flex justify-between gap-1"><span>Remaining Refund</span><span>{inr(m.remainingRefund)}</span></div>}
          {m.refundStatus && <div className="flex justify-between gap-1"><span>Payment Status</span><span>{m.refundStatus}</span></div>}
        </div>
        <div>
          <div className="flex justify-between gap-1"><span>Taxable Val</span><span>{inr(m.taxable)}</span></div>
          <div className="flex justify-between gap-1"><span>CGST</span><span>{inr(m.cgst)}</span></div>
          <div className="flex justify-between gap-1"><span>SGST</span><span>{inr(m.sgst)}</span></div>
          {m.igst > 0 && <div className="flex justify-between gap-1"><span>IGST</span><span>{inr(m.igst)}</span></div>}
          <div className="flex justify-between gap-1"><span>Round Off</span><span>{inr(m.roundOff)}</span></div>
          <div className="flex justify-between gap-1 border-t border-black font-bold"><span>Net Return Amt</span><span>{inr(m.netAmount)}</span></div>
        </div>
      </div>
      {showReturnedLoyalty(m.loyalty) && (
        <div className="mt-0.5 text-[9.5px] font-bold">
          LOYALTY POINTS RETURNED: {m.loyalty.pointsReturned}
        </div>
      )}
      {m.loyalty.pointsRestored > 0 && (
        <div className="mt-0.5 text-[9.5px] font-bold">
          LOYALTY POINTS RESTORED: {m.loyalty.pointsRestored}
        </div>
      )}
      {m.loyalty.exchangePointsEarned > 0 && (
        <div className="mt-0.5 text-[9.5px] font-bold">
          LOYALTY POINTS EARNED ON EXCHANGE PURCHASE: {m.loyalty.exchangePointsEarned}
        </div>
      )}

      {/* ---------------------------------------------- tax summary -- */}
      <Rule />
      <div className="text-center font-bold">TAX SUMMARY</div>
      <table className="mt-0.5 w-full border-collapse text-[9.5px]">
        <thead>
          <tr className="border-y border-black">
            <th className="text-left">HSN</th>
            <th className="text-right">Taxable</th>
            <th className="text-right">CGST</th>
            <th className="text-right">SGST</th>
            <th className="text-right">Total Tax</th>
          </tr>
        </thead>
        <tbody>
          {m.hsnRows.map((h) => (
            <tr key={h.key}>
              <td>{h.hsn}</td>
              <td className="text-right">{h.taxable == null ? '—' : inr(h.taxable)}</td>
              <td className="text-right">{h.interstate ? '0%' : h.rate != null ? `${r2(h.rate / 2)}%` : ''} {inr(h.cgst)}</td>
              <td className="text-right">{h.interstate ? (h.rate != null ? `${r2(h.rate)}%I` : 'IGST') : (h.rate != null ? `${r2(h.rate / 2)}%` : '')} {inr(h.interstate ? h.igst : h.sgst)}</td>
              <td className="text-right">{inr(h.tax)}</td>
            </tr>
          ))}
          <tr className="border-t border-black font-bold">
            <td>Totals</td>
            <td className="text-right">{inr(m.taxable)}</td>
            <td className="text-right">{inr(m.cgst)}</td>
            <td className="text-right">{inr(m.igst > 0 ? r2(m.sgst + m.igst) : m.sgst)}</td>
            <td className="text-right">{inr(m.taxSum)}</td>
          </tr>
        </tbody>
      </table>

      {/* ------------------------------------------------- footer -- */}
      <Rule />
      <div className="text-center font-bold">{THANK_YOU}</div>
      {/* the return's own barcode - the credit note number, scannable to find
          this return, as on the POS sale receipt */}
      <div className="mt-2 flex justify-center">
        <BarcodeSvg value={doc.invoiceNo || ''} height={40} width={1.6} displayValue fontSize={13} className="block h-[16mm] w-[62mm]" />
      </div>
      {/* chosen footer template, added after everything */}
      <FooterTemplateBlock tpl={footerTpl} />
    </main>
  );
}

/* A5 / A4 RETURN INVOICE - the receipt's details laid out as a page, matching
   the POS sale sheet: letterhead, customer beside the return particulars, one
   ruled table of lines, refund modes beside the tax figures, the HSN tax
   summary, then the thank-you line and the barcode. */
function ReturnSheet({ doc, m, paper, footerTpl = null }) {
  const info = m.info;
  const customerName = info.customerName || doc.customerName || 'Walk-in Customer';
  const customerContact = info.customerContact || doc.customerContact || '';
  const address = info.customerAddress || doc.customerAddress || '';
  const reason = info.reason || doc.reason || '';
  const processedBy = info.processedBy || doc.processedBy || '';
  const parentInvoice = info.parentInvoice || doc.parentInvoice || '-';
  const th = 'px-1.5 py-1 font-bold';
  const td = 'px-1.5 py-0.5 align-top';
  const Rule = () => <div className="my-1.5 border-t border-dashed border-black" />;
  const Line = ({ label, children }) => (
    <div className="flex justify-between gap-2"><span>{label}</span><span>{children}</span></div>
  );

  return (
    <main
      className="pos-return-sheet bg-white leading-snug text-black shadow print:shadow-none"
      style={{
        width: paper.w + 'mm',
        minHeight: paper.h + 'mm',
        padding: paper.pad + 'mm',
        fontSize: paper.font + 'px',
      }}
    >
      {/* ------------------------------------------------ letterhead -- */}
      <div className="relative text-center">
        <div className="flex items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {showLogoFor(info.businessName) && <img src={LOGO} alt={info.businessName || 'Logo'} style={{ width: paper.w * 0.32 + 'mm' }} />}
        </div>
        <div className="mt-0.5 tracking-[0.15em]" style={{ fontSize: '0.75em' }}>{TAGLINE}</div>
        <div className="mt-1 font-bold" style={{ fontSize: '1.35em' }}>{info.businessName || ''}</div>
        {(info.address || info.locationName) && <div>{info.address || info.locationName}</div>}
        {info.phone && <div>Ph: {info.phone}</div>}
        {info.gstin && <div className="font-bold">GSTIN: {info.gstin}</div>}
        <div className="mt-1 font-bold tracking-wide" style={{ fontSize: '1.3em' }}>POS RETURN INVOICE</div>
      </div>

      {/* --------------------------------- customer | return particulars -- */}
      <Rule />
      <div className="grid grid-cols-2 gap-x-6">
        <div>
          <div>Customer: {customerName}{customerContact ? ' (' + customerContact + ')' : ''}</div>
          {address && <div>Address: {address}</div>}
          {reason && <div>Reason: {reason}</div>}
          {processedBy && <div>Processed By: {processedBy}</div>}
        </div>
        <div className="grid grid-cols-[auto_1fr] justify-end gap-x-2">
          <span>Return Inv #</span><b>: {doc.invoiceNo || '-'}</b>
          <span>Orig Inv</span><span>: {parentInvoice}</span>
          <span>Date</span><span>: {m.dateText}</span>
          <span>Time</span><span>: {m.timeText}</span>
          <span>Counter</span><span>: {info.counterName || '-'}</span>
          <span>SP</span><span>: {info.salesPerson || '-'}</span>
        </div>
      </div>

      {/* ------------------------------------------------------ items -- */}
      <table className="mt-1.5 w-full border-collapse">
        <thead>
          <tr className="border-y border-dashed border-black">
            <th className={th + ' text-left'} style={{ width: '5%' }}>Sl.</th>
            <th className={th + ' text-left'}>Item Description</th>
            <th className={th + ' text-left'} style={{ width: '12%' }}>Barcode</th>
            <th className={th + ' text-right'} style={{ width: '6%' }}>Qty</th>
            <th className={th + ' text-center'} style={{ width: '10%' }}>HSN</th>
            <th className={th + ' text-right'} style={{ width: '6%' }}>GST</th>
            <th className={th + ' text-right'} style={{ width: '9%' }}>RSP</th>
            <th className={th + ' text-right'} style={{ width: '7%' }}>Disc%</th>
            <th className={th + ' text-right'} style={{ width: '9%' }}>Disc Amt</th>
            <th className={th + ' text-right'} style={{ width: '10%' }}>Net Amt</th>
          </tr>
        </thead>
        <tbody>
          {m.items.map((it, i) => (
            <tr key={i}>
              <td className={td}>{i + 1}</td>
              <td className={td + ' font-semibold'}>{it.description || it.itemName || it.name || it.itemCode || '-'}</td>
              <td className={td}>{it.barcodeNo || it.barcode || '-'}</td>
              <td className={td + ' text-right'}>{qtyText(lineQty(it))}</td>
              <td className={td + ' text-center'}>{it.hsn || '-'}</td>
              <td className={td + ' text-right'}>{r2(it.gst)}%</td>
              <td className={td + ' text-right'}>{lineMoney(lineRsp(it))}</td>
              <td className={td + ' text-right'}>{r2(it.discountPct)}</td>
              <td className={td + ' text-right'}>{lineMoney(lineDisc(it))}</td>
              <td className={td + ' text-right'}>{lineMoney(lineNet(it))}</td>
            </tr>
          ))}
          {/* RSP, discount and net totals under their own headings */}
          <tr className="border-y border-dashed border-black font-bold">
            <td className={td} colSpan={6}>Totals &nbsp; Pc(s) {qtyText(m.pcs)} &nbsp; Mtr {qtyText(m.mtr)}</td>
            <td className={td + ' text-right'}>{lineMoney(m.rspSum)}</td>
            <td className={td} />
            <td className={td + ' text-right'}>{lineMoney(m.discSum)}</td>
            <td className={td + ' text-right'}>{lineMoney(m.netSum)}</td>
          </tr>
        </tbody>
      </table>

      {/* ------------------------------- refund modes | tax figures -- */}
      <div className="mt-1.5 grid grid-cols-2 gap-x-8">
        <div>
          <div className="font-bold">REFUND PAYMENT MODE:</div>
          {m.cashRefund > 0 && <Line label="CASH REFUND">{inr(m.cashRefund)}</Line>}
          {m.upiCardRefund > 0 && <Line label="UPI/CARD REFUND">{inr(m.upiCardRefund)}</Line>}
          {m.otherRefundRows.map(([label, amount]) => <Line key={label} label={label}>{inr(amount)}</Line>)}
          {m.exchangeAdjustment > 0 && <Line label="EXCHANGE CREDIT">{inr(m.exchangeAdjustment)}</Line>}
          {m.customerCredit > 0 && <Line label="CUSTOMER CREDIT">{inr(m.customerCredit)}</Line>}
          <div className="mt-0.5 border-t border-black pt-0.5 font-bold"><Line label="Total Return Amt">{inr(m.netAmount)}</Line></div>
          <Line label="Actual Refunded">{inr(m.refundedAmount)}</Line>
          {m.remainingRefund > 0 && <Line label="Remaining Refund">{inr(m.remainingRefund)}</Line>}
          {m.refundStatus && <Line label="Payment Status">{m.refundStatus}</Line>}
        </div>
        <div>
          <Line label="Taxable Val">{inr(m.taxable)}</Line>
          <Line label="CGST">{inr(m.cgst)}</Line>
          <Line label="SGST">{inr(m.sgst)}</Line>
          {m.igst > 0 && <Line label="IGST">{inr(m.igst)}</Line>}
          <Line label="Round Off">{inr(m.roundOff)}</Line>
          <div className="mt-0.5 flex justify-between gap-2 border-t border-black pt-0.5 font-bold" style={{ fontSize: '1.2em' }}>
            <span>Net Return Amt</span><span>{inr(m.netAmount)}</span>
          </div>
        </div>
      </div>
      {showReturnedLoyalty(m.loyalty) && (
        <div className="mt-1 font-bold" style={{ fontSize: '0.9em' }}>
          LOYALTY POINTS RETURNED: {m.loyalty.pointsReturned}
        </div>
      )}
      {m.loyalty.pointsRestored > 0 && (
        <div className="mt-1 font-bold" style={{ fontSize: '0.9em' }}>
          LOYALTY POINTS RESTORED: {m.loyalty.pointsRestored}
        </div>
      )}
      {m.loyalty.exchangePointsEarned > 0 && (
        <div className="mt-1 font-bold" style={{ fontSize: '0.9em' }}>
          LOYALTY POINTS EARNED ON EXCHANGE PURCHASE: {m.loyalty.exchangePointsEarned}
        </div>
      )}

      {/* ---------------------------------------------- tax summary -- */}
      <Rule />
      <div className="text-center font-bold">TAX SUMMARY</div>
      <table className="mt-0.5 w-full border-collapse">
        <thead>
          <tr className="border-y border-black">
            <th className={th + ' text-left'} rowSpan={2}>HSN</th>
            <th className={th + ' text-right'} rowSpan={2}>Taxable Value</th>
            <th className={th + ' text-center'} colSpan={2}>CGST</th>
            <th className={th + ' text-center'} colSpan={2}>SGST</th>
            <th className={th + ' text-right'} rowSpan={2}>Total Tax</th>
          </tr>
          <tr className="border-b border-black">
            <th className={th + ' text-right'}>Rate</th>
            <th className={th + ' text-right'}>Amount</th>
            <th className={th + ' text-right'}>Rate</th>
            <th className={th + ' text-right'}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {m.hsnRows.map((h) => (
            <tr key={h.key}>
              <td className={td}>{h.hsn}</td>
              <td className={td + ' text-right'}>{h.taxable == null ? '—' : inr(h.taxable)}</td>
              <td className={td + ' text-right'}>{h.rate == null ? '—' : h.interstate ? '0%' : `${r2(h.rate / 2)}%`}</td>
              <td className={td + ' text-right'}>{inr(h.cgst)}</td>
              <td className={td + ' text-right'}>{h.rate == null ? '—' : h.interstate ? `${r2(h.rate)}% (IGST)` : `${r2(h.rate / 2)}%`}</td>
              <td className={td + ' text-right'}>{inr(h.interstate ? h.igst : h.sgst)}</td>
              <td className={td + ' text-right'}>{inr(h.tax)}</td>
            </tr>
          ))}
          <tr className="border-t border-black font-bold">
            <td className={td}>Totals</td>
            <td className={td + ' text-right'}>{inr(m.taxable)}</td>
            <td className={td} />
            <td className={td + ' text-right'}>{inr(m.cgst)}</td>
            <td className={td} />
            <td className={td + ' text-right'}>{inr(m.igst > 0 ? r2(m.sgst + m.igst) : m.sgst)}</td>
            <td className={td + ' text-right'}>{inr(m.taxSum)}</td>
          </tr>
        </tbody>
      </table>

      {/* ------------------------------------------------- footer -- */}
      <Rule />
      <div className="text-center font-bold">{THANK_YOU}</div>
      {/* the return's own barcode, as on the receipt */}
      <div className="mt-2 flex justify-center">
        <BarcodeSvg value={doc.invoiceNo || ''} height={40} width={1.8} displayValue fontSize={13} className="block h-[16mm] w-[70mm]" />
      </div>
      {/* chosen footer template, added after everything */}
      <FooterTemplateBlock tpl={footerTpl} />
    </main>
  );
}

/* THE INVOICE FOOTER TEMPLATE, from Masters -> POS Footer Templates. Sits
   after the last line of the return bill, inside the same paper width, so
   nothing above it moves. Renders nothing when none is picked. */
function FooterTemplateBlock({ tpl }) {
  if (!tpl) return null;
  const links = [
    [tpl.reviewUrl, tpl.reviewText || 'Review us on Google'],
    [tpl.ecommerceUrl, tpl.ecommerceName || tpl.ecommerceUrl],
    [tpl.instagramUrl, tpl.instagramText || 'Follow us on Instagram'],
    [tpl.communityUrl, tpl.communityText || 'Join our Community'],
  ].filter(([url]) => /^https?:\/\//i.test(url || ''));
  if (!links.length) return null;
  return (
    <div className="mt-2 break-inside-avoid border-t border-dashed border-black pt-2 text-center font-bold">
      {links.map(([url, text], i) => (
        <div key={i} className={i ? 'mt-1' : undefined}>
          <a href={url} target="_blank" rel="noopener noreferrer" className="text-black underline">{text}</a>
        </div>
      ))}
    </div>
  );
}

function PrintPosReturn() {
  const { id } = useParams();
  const router = useRouter();
  const params = useSearchParams();
  const viewOnly = params.get('view') === '1';
  const [invoice, setInvoice] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [format, setFormat] = useState('receipt');
  const [receiptHeight, setReceiptHeight] = useState(0);
  const [footers, setFooters] = useState([]);
  const [footerId, setFooterId] = useState('');
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState(null);
  /* document.body exists only in the browser - the print copy is portalled
     there once mounted */
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  const preview = useRef(null);
  const rawBusiness = invoice?.doc?.businessId;
  const businessId = rawBusiness ? String(rawBusiness._id || rawBusiness) : '';
  const footerKey = 'posFooterTemplate:' + businessId;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(FORMAT_KEY);
      if (FORMATS.some((f) => f.k === saved)) setFormat(saved);
    } catch { /* Keep the default when storage is unavailable. */ }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setInvoice(null);
    setLoadError('');
    async function loadInvoice() {
      try {
        const response = await fetch('/api/sell-pos-return/' + encodeURIComponent(id) + '?print=1', {
          cache: 'no-store', signal: controller.signal,
        });
        const data = await response.json().catch(() => ({}));
        if (controller.signal.aborted) return;
        if (!response.ok || !data.doc || !data.print) {
          setLoadError(data.error || (response.status === 404 ? 'POS return not found.' : 'Unable to load POS return.'));
          return;
        }
        setInvoice(data);
      } catch {
        if (!controller.signal.aborted) setLoadError('Unable to load POS return.');
      }
    }
    loadInvoice();
    return () => controller.abort();
  }, [id]);

  useEffect(() => {
    if (!businessId) return undefined;
    const controller = new AbortController();
    setFooters([]);
    try { setFooterId(localStorage.getItem(footerKey) || ''); } catch { setFooterId(''); }
    fetch('/api/pos-footer-template?active=1&perPage=200&business=' + encodeURIComponent(businessId), {
      cache: 'no-store', signal: controller.signal,
    }).then(async (response) => {
      if (response.ok) {
        const data = await response.json();
        if (!controller.signal.aborted) setFooters(data.rows || []);
      }
    }).catch(() => {});
    return () => controller.abort();
  }, [businessId, footerKey]);

  /* ONE PAGE, AS LONG AS THE RECEIPT: the 80 mm page is sized to the
     receipt's measured height, so it never spills onto a second page. */
  useEffect(() => {
    if (!invoice || format !== 'receipt' || !preview.current) return undefined;
    const sheet = preview.current.firstElementChild;
    if (!sheet) return undefined;
    const observer = new ResizeObserver(() => {
      if (sheet.offsetHeight) setReceiptHeight(Math.ceil(sheet.offsetHeight * 25.4 / 96) + 2);
    });
    observer.observe(sheet);
    return () => observer.disconnect();
  }, [invoice, format]);

  function rememberFormat(next) {
    setFormat(next);
    try { localStorage.setItem(FORMAT_KEY, next); } catch { /* Storage is optional. */ }
  }

  function selectFooter(event) {
    setFooterId(event.target.value);
    try { localStorage.setItem(footerKey, event.target.value); } catch { /* Storage is optional. */ }
  }

  async function exportPdf(recipient) {
    if (working || !preview.current) return;
    setMessage('');
    setWorking(true);
    try {
      const element = preview.current.firstElementChild;
      await Promise.all(Array.from(element.querySelectorAll('img'), (img) => img.decode().catch(() => {})));
      const html2pdf = (await import('html2pdf.js')).default;
      const name = 'Return_Invoice_' + String(invoice.doc.invoiceNo || id).replace(/[^\w-]+/g, '_') + '.pdf';
      const blob = await html2pdf().set({
        filename: name,
        margin: 0,
        html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', windowWidth: Math.max(window.innerWidth, element.offsetWidth) },
        pagebreak: { avoid: ['tr', 'dl'] },
        jsPDF: { unit: 'mm', orientation: 'portrait', format: format === 'receipt' ? [80, Math.ceil(element.scrollHeight * 25.4 / 96) + 2] : format },
      }).from(element).outputPdf('blob');

      if (recipient) {
        const form = new FormData();
        form.set('invoiceId', id);
        form.set('documentType', 'return');
        form.set('to', recipient);
        form.set('file', blob, name);
        const response = await fetch('/api/invoice-email', { method: 'POST', body: form });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Unable to email the return invoice.');
        setEmail(null);
        setMessage('Return invoice emailed.');
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (error) {
      setMessage(error.message || 'Unable to prepare the return invoice PDF.');
    } finally {
      setWorking(false);
    }
  }

  const close = () => router.push(params.get('source') === 'pos' ? POS : LIST);
  if (loadError || !invoice) {
    return (
      <div className="p-6">
        <p role={loadError ? 'alert' : 'status'}>{loadError || 'Loading return invoice…'}</p>
        <button type="button" className="btn mt-2" onClick={close}>Close</button>
      </div>
    );
  }

  const paper = PAPER[format] || null;
  const pageSize = format === 'receipt'
    ? (receiptHeight ? '80mm ' + receiptHeight + 'mm' : 'auto')
    : paper.name + ' portrait';
  const footerTpl = footers.find((row) => row._id === footerId) || null;
  const model = buildModel(invoice.doc, invoice.print);
  const documentView = paper
    ? <ReturnSheet doc={invoice.doc} m={model} paper={paper} footerTpl={footerTpl} />
    : <ReturnReceipt doc={invoice.doc} m={model} footerTpl={footerTpl} />;

  return (
    <div className="py-4">
      <div className="no-print mx-auto mb-2 flex max-w-full flex-wrap items-center justify-center gap-1.5"
        style={{ width: paper ? paper.w + 'mm' : '80mm' }}>
        {!viewOnly && (
          <>
            <div role="group" aria-label="Paper size" className="inline-flex overflow-hidden rounded border border-line">
              {FORMATS.map((f) => (
                <button key={f.k} type="button" aria-pressed={f.k === format} onClick={() => rememberFormat(f.k)}
                  className={'px-2 py-1 text-[11px] font-semibold ' + (f.k === format ? 'bg-brand text-white' : 'bg-white')}>{f.label}</button>
              ))}
            </div>
            <select className="f-input w-auto" aria-label="Invoice footer" value={footerTpl ? footerId : ''} onChange={selectFooter}>
              <option value="">No footer</option>
              {footers.map((row) => <option key={row._id} value={row._id}>{row.templateName || 'Footer'}</option>)}
            </select>
            <button type="button" className="btn bg-[#0d9488] text-white" disabled={working} title="Download PDF" aria-label="Download PDF" onClick={() => exportPdf()}><Icon name="download" size={15} /></button>
            <button type="button" className="btn bg-brand text-white" disabled={working} title="Email invoice" aria-label="Email invoice" onClick={() => { setMessage(''); setEmail(invoice.print.customerEmail || ''); }}><Icon name="mail" size={15} /></button>
            <button type="button" className="btn" onClick={() => window.print()}><Icon name="printer" size={14} /> Print Invoice</button>
          </>
        )}
        <button type="button" className="btn border-danger bg-danger text-white" title="Close" aria-label="Close" onClick={close}><Icon name="x" size={15} /></button>
      </div>
      {email !== null && (
        <form className="no-print mx-auto mb-3 flex w-fit flex-wrap items-end gap-2 rounded border border-line bg-white p-2"
          onSubmit={(event) => { event.preventDefault(); exportPdf(email.trim()); }}>
          <label className="text-xs font-semibold">Customer email
            <input className="f-input block" type="email" required value={email} disabled={working} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <button type="submit" className="btn btn-primary" disabled={working}>Send PDF</button>
          <button type="button" className="btn" disabled={working} onClick={() => setEmail(null)}>Cancel</button>
        </form>
      )}
      {message && <p role="status" className="no-print mb-2 text-center text-xs">{message}</p>}
      <div ref={preview} className="no-print overflow-x-auto">{documentView}</div>
      {/* The screen copy sits inside the app shell, which globals.css hides
          at print time; the print copy is portalled straight under <body> as
          .print-doc, which that rule keeps. */}
      {mounted && createPortal(<div className="print-doc pos-return-print-copy">{documentView}</div>, document.body)}
      <style jsx global>{`
        /* TrueType receipt face, as on the POS sale receipt: Arial Narrow,
           then its metric-compatible stand-ins; the A5 / A4 sheets use the
           same face. */
        .pos-return-receipt, .pos-return-sheet {
          font-family: 'Arial Narrow', 'Arial Unicode MS', 'Liberation Sans Narrow', 'Nimbus Sans Narrow', Arial, 'Liberation Sans', sans-serif;
          font-stretch: condensed;
        }
        @media screen {
          .pos-return-print-copy { display: none !important; }
        }
        @media print {
          @page { size: ${pageSize}; margin: 0; }
          .print-doc.pos-return-print-copy { padding: 0 !important; margin: 0 !important; }
          .pos-return-print-copy .pos-return-receipt { width: 80mm !important; padding: 2mm !important; margin: 0 auto !important; box-shadow: none !important; }
          .pos-return-print-copy .pos-return-sheet { margin: 0 auto !important; min-height: 0 !important; box-shadow: none !important; }
          .pos-return-receipt { width: 80mm !important; padding: 2mm !important; margin: 0 auto !important; }
          .pos-return-sheet { bottom: auto !important; margin: 0 auto !important; min-height: 0 !important; box-shadow: none !important; }
          .pos-return-sheet thead { display: table-header-group; }
          .pos-return-sheet tr { break-inside: avoid; }
        }
      `}</style>
    </div>
  );
}

export default function PrintPosReturnPage() {
  return <Suspense fallback={<div className="p-6">Loading return invoice…</div>}><PrintPosReturn /></Suspense>;
}

import { cashierBarcode, cashierCustomerSnapshot, cashierImage } from '@/lib/cashierData';
import { isCashierRole } from '@/lib/roles';
import { cashierOwnerId } from '@/lib/posOwnership';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import PosInvoice from '@/models/PosInvoice';
import PosReturn from '@/models/PosReturn';
import { handler, json } from '@/lib/apiError';
import { requirePermission, PERMISSIONS } from '@/lib/rbac';
import { escapeRegex } from '@/lib/validate';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import { imageUrl, barcodeCandidates, lineBarcodeSpellings } from '@/lib/inventory';
import { barcodeKey } from '@/lib/barcodeValue';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { returnedQtyByBarcode, computeReturnLineAmounts, openSaleQtyForBarcode, round2, round3, soldReturnLines } from '@/lib/posReturn';
import { activePosTransaction, proratedReturnValue } from '@/lib/posFinancials';

import { assertCashierHistoryAccess } from '@/lib/posHistory';
import { originalPosInvoiceFilter, originalPosInvoiceSearch } from '@/lib/posReturnScope';
import PosCounter from '@/models/PosCounter';

const POS_RETURN = { screen: SCREENS.POS_RETURN, label: 'POS returns' };

/* GET /api/sell-pos-return/lookup?invoice=<no|id>&barcode=<no>&business=&location=

   Finds the sale a customer is returning against and reports, line by line,
   what is still returnable.

   Two ways in, because both happen at a counter:
     - the customer has the receipt      -> invoice number
     - the customer has only the garment -> barcode, which resolves to the
                                            invoice it was sold on

   Every line comes back with `returnable` already decided and, when it is
   not, the reason - so the till never offers a button that will be refused
   on submit. */

export const GET = handler(async (req) => {
  const session = await requirePermission(PERMISSIONS.POS_RETURN);
  const cashier = isCashierRole(session.role);
  const sp = new URL(req.url).searchParams;
  await dbConnect();

  const authScope = await resolveAuthorizedScope(session, {
    businessId: sp.get('business'),
    locationId: sp.get('location'),
    requireLocation: cashier,
  });
  if (!authScope.ok) return scopeErrorResponse(authScope);
  const business = authScope.businessId || sp.get('business');

  let gate = await screenDenial({
    session, ...POS_RETURN, action: PERM.CREATE, businessId: business,
  });
  if (gate && !cashier) {
    gate = await screenDenial({
      session, ...POS_RETURN, action: PERM.READ, businessId: business,
    });
  }
  if (gate) return json({ error: gate.message, code: gate.code }, 403);
  const invoiceRef = (sp.get('invoice') || '').trim();
  const barcode = (sp.get('barcode') || '').trim();

  const scopeFilter = originalPosInvoiceFilter(authScope);
  const search = originalPosInvoiceSearch(sp);

  /* A THIRD WAY IN: the customer. The till passes the customer it has
     selected, and the return screen lists that customer's bills for the
     operator to tick one - no invoice number needed. Answers with the bills
     only; ticking one then comes back through ?invoice= for its lines. */
  const customer = (sp.get('customer') || '').trim();
  if ((customer || Object.keys(search).length) && !invoiceRef && !barcode) {
    if (customer && !isValidObjectId(customer)) return json({ error: 'Unknown customer.', code: 'BAD_INPUT' }, 400);
    const bills = await PosInvoice.find({
      ...scopeFilter, ...search, ...(customer ? { customerId: customer } : {}),
    })
      .sort({ date: -1, createdAt: -1 })
      .limit(50)
      .select('invoiceNo date createdAt totalAmount paid items customerSnapshot customerContact createdByName')
      .lean();

    /* how much on each bill has already come back (quantity-aware for partial returns) */
    const returns = bills.length
      ? await PosReturn.find({ parentInvoiceId: { $in: bills.map((b) => b._id) }, ...activePosTransaction })
        .select('parentInvoiceId invoiceNo items')
        .lean()
      : [];
    const returnsByBill = new Map();
    returns.forEach((r) => {
      const key = String(r.parentInvoiceId);
      const list = returnsByBill.get(key) || [];
      list.push(r);
      returnsByBill.set(key, list);
    });

    const snap = customer ? bills[0]?.customerSnapshot : null;
    return json({
      ok: true,
      customer: customer ? {
        _id: customer,
        name: snap?.businessName
          || [snap?.firstName, snap?.middleName, snap?.lastName].filter(Boolean).join(' ') || '',
        contact: bills[0]?.customerContact || snap?.billingMobile || '',
      } : null,
      bills: bills.map((b) => {
        const billReturns = returnsByBill.get(String(b._id)) || [];
        const { qtyByKey } = returnedQtyByBarcode(billReturns);
        const soldLines = soldReturnLines(b).filter((l) => l.barcodeNo);
        let returnedLines = 0;
        let returnableLines = 0;
        soldLines.forEach((l) => {
          const soldQty = round3(Number(l.qty) || 1);
          const retQty = round3(qtyByKey.get(barcodeKey(l.barcodeNo)) || 0);
          if (retQty > 0) returnedLines += 1;
          if (round3(soldQty - retQty) > 0.0005) returnableLines += 1;
        });
        return {
          _id: String(b._id),
          invoiceNo: b.invoiceNo || '',
          date: b.date || b.createdAt,
          cashierName: b.createdByName || '',
          customerName: b.customerSnapshot?.businessName
            || [b.customerSnapshot?.firstName, b.customerSnapshot?.lastName].filter(Boolean).join(' '),
          itemCount: soldLines.length,
          totalAmount: Number(b.totalAmount || 0),
          paid: Number(b.paid || 0),
          returnedCount: returnedLines,
          /* a bill with nothing left to take back is shown, but marked */
          returnableCount: returnableLines,
        };
      }),
    });
  }

  if (!invoiceRef && !barcode) {
    return json({ error: 'Enter an invoice number or scan an item.', code: 'BAD_INPUT' }, 400);
  }

  const scope = scopeFilter;

  let invoice = null;
  if (invoiceRef) {
    invoice = isValidObjectId(invoiceRef)
      ? await PosInvoice.findOne({ _id: invoiceRef, ...scope }).lean()
      : await PosInvoice.findOne({
        invoiceNo: { $regex: '^' + escapeRegex(invoiceRef) + '$', $options: 'i' },
        ...scope,
      }).lean();
  } else {
    const candidates = await barcodeCandidates([barcode], { businessId: authScope.businessId || null });
    const spellings = lineBarcodeSpellings([barcode], candidates);
    const recentInvoices = await PosInvoice.find({
      items: { $elemMatch: { isReturn: { $ne: true }, barcodeNo: { $in: spellings } } },
      ...scope,
    })
      .sort({ date: -1, createdAt: -1 })
      .limit(25)
      .lean();

    if (recentInvoices.length === 1) {
      invoice = recentInvoices[0];
    } else if (recentInvoices.length > 1) {
      const returns = await PosReturn.find({
        ...activePosTransaction,
        parentInvoiceId: { $in: recentInvoices.map((i) => i._id) },
      }).select('parentInvoiceId items').lean();
      const byParent = new Map();
      returns.forEach((r) => {
        const pid = String(r.parentInvoiceId || '');
        if (!byParent.has(pid)) byParent.set(pid, []);
        byParent.get(pid).push(r);
      });
      invoice = recentInvoices.find((inv) => {
        const { availableQty } = openSaleQtyForBarcode(
          inv,
          barcode,
          candidates,
          byParent.get(String(inv._id)) || []
        );
        return availableQty > 0.0005;
      }) || recentInvoices[0];
    }
  }

  if (!invoice) {
    return json({
      error: invoiceRef
        ? 'No sale found for invoice ' + invoiceRef + '.'
        : 'Barcode ' + barcode + ' has not been sold, so there is nothing to return.',
      code: 'NOT_FOUND',
    }, 404);
  }

  const counter = !invoice.createdByName && invoice.counterId
    ? await PosCounter.findOne({ _id: invoice.counterId, businessId: invoice.businessId, locationId: invoice.locationId })
      .select('counterName').lean()
    : null;

  const canViewOriginal = !(await assertCashierHistoryAccess(session, invoice)
    || await screenDenial({ session, screen: SCREENS.POS, action: PERM.READ, businessId: invoice.businessId }));

  /* what earlier credits already took back (quantity-aware per barcode) */
  const priorReturns = await PosReturn.find({ parentInvoiceId: invoice._id, ...activePosTransaction })
    .select('invoiceNo date items refundAmount processedByUserId').lean();

  const ownerId = cashier ? String(cashierOwnerId(session) || '') : '';
  const visibleReturns = cashier
    ? priorReturns.filter(row => ownerId && String(row.processedByUserId || '') === ownerId)
    : priorReturns;
  const { qtyByKey } = returnedQtyByBarcode(priorReturns);
  const { docsByKey } = returnedQtyByBarcode(visibleReturns);

  /* Each line's composed value, so the screen can tick a line from a label
     that encodes it without asking the server again. One query over the
     lines' numbers; of rows sharing a number, the one sold on this invoice. */
  const lineNos = [...new Set((invoice.items || []).map((l) => String(l.barcodeNo || '')).filter(Boolean))];
  const units = lineNos.length
    ? await BarcodeLabel.find({
      barcodeNo: { $in: lineBarcodeSpellings(lineNos) },
      ...(invoice.businessId ? { businessId: String(invoice.businessId) } : {}),
    }).select('barcodeNo barcodeGenerated billingId').lean()
    : [];
  const soldHere = (u) => String(u.billingId || '') === String(invoice._id);
  const generatedOf = new Map();
  units.forEach((u) => {
    const key = barcodeKey(u.barcodeNo);
    if (!generatedOf.has(key) || soldHere(u)) generatedOf.set(key, u.barcodeGenerated || '');
  });

  const lines = soldReturnLines(invoice).map((l) => {
    const code = String(l.barcodeNo || '');
    const key = code ? barcodeKey(code) : '';
    const priorDocs = key ? (docsByKey.get(key) || []) : [];
    const soldQty = round3(Number(l.qty) || 1);
    const returnedQty = key && !l.isReturn ? round3(qtyByKey.get(key) || 0) : 0;
    const availableQty = !code || l.isReturn ? 0 : round3(Math.max(0, soldQty - returnedQty));

    const fullAmounts = computeReturnLineAmounts(l, soldQty);
    const availAmounts = computeReturnLineAmounts(l, availableQty > 0 ? availableQty : 0, returnedQty);
    const unitRefundValue = soldQty > 0 ? round2(l.creditValue / soldQty) : 0;
    const uom = String(l.uom || '').trim();
    const allowDecimal = /mtr|meter|metre|kg|gm|grm|ltr|liter|yd|yard/i.test(uom) || (soldQty % 1 !== 0);
    const returnable = Boolean(code) && !l.isReturn && availableQty > 0.0005;

    let blockedReason = '';
    if (!code) {
      blockedReason = 'This line was billed without a barcode, so there is no unit to take back.';
    } else if (l.isReturn) {
      blockedReason = 'Exchange credit lines cannot be returned.';
    } else if (availableQty <= 0.0005) {
      blockedReason = 'Already returned in full' + (priorDocs.length ? ' on ' + priorDocs.join(', ') : '') + '.';
    }

    return {
      barcodeNo: cashier ? cashierBarcode(code) : code,
      ...(!cashier ? { barcodeGenerated: key ? generatedOf.get(key) || '' : '' } : {}),
      itemCode: l.itemCode || l.code || '',
      itemName: l.itemName || l.name || '',
      description: l.description || '',
      hsn: l.hsn || '',
      gst: fullAmounts.gst,
      uom,
      allowDecimal,
      isReturn: Boolean(l.isReturn),
      /* who sold it. An exchange line should come back attributed to the
         person who made the original sale, not to whoever is at the till
         now - otherwise the credit lands against the wrong name. */
      salesPerson: l.salesPerson ? String(l.salesPerson) : '',
      qty: soldQty,
      soldQty,
      returnedQty,
      availableQty,
      rate: fullAmounts.rate,
      rsp: Number(l.rsp ?? fullAmounts.rate) || 0,
      discountPct: fullAmounts.discountPct,
      discountAmt: fullAmounts.discountAmt,
      netAmount: fullAmounts.netAmount,
      creditValue: l.creditValue,
      unitRefundValue,
      refundValue: returnable ? proratedReturnValue(l.creditValue, soldQty, availableQty, returnedQty) : 0,
      taxAmount: returnable ? availAmounts.taxAmount : 0,
      taxableAmount: returnable ? availAmounts.taxableAmount : 0,
      image: cashier ? cashierImage(imageUrl(l.image)) : imageUrl(l.image || ''),

      returnable: cashier ? returnable && Boolean(cashierBarcode(code)) : returnable,
      blockedReason,
      returnedOn: priorDocs.join(', '),
    };
  });

  return json({
    ok: true,
    invoice: {
      _id: String(invoice._id),
      invoiceNo: invoice.invoiceNo,
      date: invoice.date || invoice.createdAt,
      cashierName: invoice.createdByName || counter?.counterName || '',
      canViewOriginal,
      customerId: invoice.customerId ? String(invoice.customerId) : '',
      customerContact: invoice.customerContact || '',
      customerSnapshot: cashier ? cashierCustomerSnapshot(invoice.customerSnapshot) : invoice.customerSnapshot || null,
      totalAmount: invoice.totalAmount,
      paid: invoice.paid,
      billingType: invoice.billingType,
      locationId: invoice.locationId ? String(invoice.locationId) : '',
      stockPointId: invoice.stockPointId ? String(invoice.stockPointId) : '',
    },
    lines,
    priorReturns: visibleReturns.map((r) => ({
      invoiceNo: r.invoiceNo, date: r.date, refundAmount: r.refundAmount,
      count: (r.items || []).length,
      qty: round3((r.items || []).reduce((a, l) => a + (Number(l.qty) || 0), 0)),
    })),
    summary: {
      soldCount: lines.filter((l) => !l.isReturn).length,
      returnableCount: lines.filter((l) => l.returnable).length,
      alreadyReturnedCount: lines.filter((l) => l.returnedQty > 0).length,
      maxRefund: round2(lines.filter((l) => l.returnable).reduce((a, l) => a + l.refundValue, 0)),
    },
  });
});

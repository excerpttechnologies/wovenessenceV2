/* Barcode Report - batch loader for realized profit.

   Loads every document a barcode's sale and return movements need in ONE
   round of batched queries (barcode cost rows, POS / Sales invoices, POS /
   Sales returns and their parent invoices, inter-store sales invoices and
   their returns) and hands plain objects to the pure calculator in
   lib/barcodeProfitMath.js. No per-movement queries.

   Cancelled / voided / draft / deleted invoices are excluded with the same
   activePosTransaction filter the POS screens and return flow use. */

import { Types, isValidObjectId } from 'mongoose';
import PosInvoice from '@/models/PosInvoice';
import PosReturn from '@/models/PosReturn';
import SalesInvoice from '@/models/SalesInvoice';
import SalesReturn from '@/models/SalesReturn';
import StoreSalesInvoice from '@/models/StoreSalesInvoice';
import StoreSalesReturn from '@/models/StoreSalesReturn';
import StoreDeliveryChallan from '@/models/StoreDeliveryChallan';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import { activePosTransaction } from '@/lib/posFinancials';
import { extractBarcodePricingInputs } from '@/lib/icProfitSharing';
import { computeMovementProfits } from '@/lib/barcodeProfitMath';

const str = (v) => String(v ?? '').trim();
const oids = (values) => values.map((v) => (isValidObjectId(String(v)) ? new Types.ObjectId(String(v)) : null)).filter(Boolean);

const INVOICE_PROJECTION = '_id invoiceNo businessId items';
const STORE_INVOICE_PROJECTION = '_id invoiceNo businessId profitSharingPercent profitShareAmount items';
const STORE_INACTIVE_STATUS = /^\s*(cancelled|canceled|void|voided|deleted)\s*$/i;

function netCostOf(row) {
  if (!row) return null;
  const { netCost } = extractBarcodePricingInputs(row);
  return Number.isFinite(netCost) && netCost > 0 ? Number(netCost) : null;
}

export async function computeBarcodeMovementProfits({ movements = [], code = '', unit = null } = {}) {
  const relevant = (movements || []).filter((m) => {
    const t = str(m?.type);
    return t === 'POS_OUT' || t === 'POS_RETURN_IN' || t === 'TRANSFER_OUT' || t === 'TRANSFER_RETURN_IN';
  });

  if (!relevant.length) {
    return {
      byIndex: (movements || []).map(() => ({ profit: null, status: 'not_sale' })),
      summary: {
        totalProfit: 0, salesProfit: 0, returnProfit: 0,
        incomplete: false, missingCostCount: 0, missingPriceCount: 0, includedCount: 0,
      },
    };
  }

  /* Which ledger rows supplied the cost (inter-company rows share a barcode
     number but carry their own landed cost) and which documents to load. */
  const rowIds = new Set();
  for (const m of movements) {
    const id = str(m?.barcodeId);
    if (isValidObjectId(id)) rowIds.add(id);
  }
  const unitId = str(unit?._id);
  if (isValidObjectId(unitId)) rowIds.add(unitId);

  const posInvoiceIds = new Set();
  const salesInvoiceIds = new Set();
  const posReturnRefIds = new Set();
  const salesReturnIds = new Set();
  const storeInvoiceIds = new Set();
  const storeReturnIds = new Set();
  const returnDcIds = new Set();

  for (const m of relevant) {
    const refId = str(m.refId);
    if (!isValidObjectId(refId)) continue;
    const refModel = str(m.refModel).toLowerCase();
    const type = str(m.type);
    if (type === 'POS_OUT') {
      if (refModel === 'salesinvoice') salesInvoiceIds.add(refId);
      else posInvoiceIds.add(refId);
    } else if (type === 'POS_RETURN_IN') {
      if (refModel === 'salesreturn') salesReturnIds.add(refId);
      else {
        /* posReturn id, or the invoice id when an edit / delete posted the
           reversal against the invoice itself. */
        posReturnRefIds.add(refId);
      }
    } else if (type === 'TRANSFER_OUT') {
      if (refModel === 'storesalesinvoice') storeInvoiceIds.add(refId);
    } else if (type === 'TRANSFER_RETURN_IN') {
      if (refModel === 'storesalesreturn') storeReturnIds.add(refId);
      else if (refModel === 'storedeliverychallan') returnDcIds.add(refId);
      else if (refModel === 'storesalesinvoice') storeInvoiceIds.add(refId);
    }
  }

  const [
    barcodeDocs, saleInvs, retRefInvs, returnDocs, salesInvs, salesRetDocs,
    storeInvs, storeRetDocs, returnDcDocs,
  ] = await Promise.all([
    rowIds.size
      ? BarcodeLabel.find({ _id: { $in: oids([...rowIds]) } })
        .select('_id finalNet purRate disc hsrPurPrice').lean()
      : [],
    posInvoiceIds.size
      ? PosInvoice.find({ _id: { $in: oids([...posInvoiceIds]) }, ...activePosTransaction })
        .select(INVOICE_PROJECTION).lean()
      : [],
    posReturnRefIds.size
      ? PosInvoice.find({ _id: { $in: oids([...posReturnRefIds]) }, ...activePosTransaction })
        .select(INVOICE_PROJECTION).lean()
      : [],
    posReturnRefIds.size
      ? PosReturn.find({ _id: { $in: oids([...posReturnRefIds]) }, ...activePosTransaction })
        .select('_id invoiceNo parentInvoiceId parentInvoice businessId items').lean()
      : [],
    salesInvoiceIds.size
      ? SalesInvoice.find({ _id: { $in: oids([...salesInvoiceIds]) }, cancelledAt: null, voidedAt: null, deletedAt: null })
        .select(INVOICE_PROJECTION).lean()
      : [],
    salesReturnIds.size
      ? SalesReturn.find({ _id: { $in: oids([...salesReturnIds]) }, cancelledAt: null, voidedAt: null, deletedAt: null })
        .select('_id salesReturnNo items').lean()
      : [],
    storeInvoiceIds.size
      ? StoreSalesInvoice.find({ _id: { $in: oids([...storeInvoiceIds]) }, status: { $not: STORE_INACTIVE_STATUS } })
        .select(STORE_INVOICE_PROJECTION).lean()
      : [],
    storeReturnIds.size
      ? StoreSalesReturn.find({ _id: { $in: oids([...storeReturnIds]) }, status: { $not: STORE_INACTIVE_STATUS } })
        .select('_id returnNo salesInvoiceId items profitShareAmount').lean()
      : [],
    returnDcIds.size
      ? StoreDeliveryChallan.find({ _id: { $in: oids([...returnDcIds]) } })
        .select('_id dcNo sourceSalesInvoiceId purchaseReturnId unacceptedReturnInvoiceIds returnDispatchMode items').lean()
      : [],
  ]);

  const invoicesById = new Map();
  const invoicesByNo = new Map();
  const addInvoice = (inv) => {
    if (!inv) return;
    const id = str(inv._id);
    if (id) invoicesById.set(id, inv);
    const no = str(inv.invoiceNo).toUpperCase();
    if (!no) return;
    const list = invoicesByNo.get(no) || [];
    if (!list.some((x) => str(x._id) === id)) list.push(inv);
    invoicesByNo.set(no, list);
  };
  [...saleInvs, ...retRefInvs].forEach(addInvoice);

  /* Parent invoices of POS returns, loaded in one more batched query. */
  const parentIds = new Set();
  const parentNos = new Set();
  for (const r of returnDocs) {
    const pid = str(r.parentInvoiceId);
    if (isValidObjectId(pid) && !invoicesById.has(pid)) parentIds.add(pid);
    const no = str(r.parentInvoice);
    if (no && !invoicesByNo.has(no.toUpperCase())) parentNos.add(no);
  }
  if (parentIds.size || parentNos.size) {
    const or = [];
    if (parentIds.size) or.push({ _id: { $in: oids([...parentIds]) } });
    if (parentNos.size) or.push({ invoiceNo: { $in: [...parentNos] } });
    const parents = await PosInvoice.find({ $or: or, ...activePosTransaction })
      .select(INVOICE_PROJECTION).lean();
    parents.forEach(addInvoice);
  }

  /* Inter-store returns: a return DC may point at a sales return and the
     original invoice, both loaded in follow-up batched queries. */
  const storeInvoicesById = new Map(storeInvs.map((inv) => [str(inv._id), inv]));
  const storeReturnsById = new Map(storeRetDocs.map((r) => [str(r._id), r]));
  const returnDcsById = new Map(returnDcDocs.map((d) => [str(d._id), d]));

  const missingStoreReturnIds = new Set();
  for (const dc of returnDcsById.values()) {
    const rid = str(dc.purchaseReturnId);
    if (isValidObjectId(rid) && !storeReturnsById.has(rid)) missingStoreReturnIds.add(rid);
  }
  if (missingStoreReturnIds.size) {
    const moreReturns = await StoreSalesReturn.find({
      _id: { $in: oids([...missingStoreReturnIds]) }, status: { $not: STORE_INACTIVE_STATUS },
    }).select('_id returnNo salesInvoiceId items profitShareAmount').lean();
    moreReturns.forEach((r) => storeReturnsById.set(str(r._id), r));
  }

  const missingStoreInvoiceIds = new Set();
  for (const r of storeReturnsById.values()) {
    const sid = str(r.salesInvoiceId);
    if (isValidObjectId(sid) && !storeInvoicesById.has(sid)) missingStoreInvoiceIds.add(sid);
  }
  for (const dc of returnDcsById.values()) {
    const sid = str(dc.sourceSalesInvoiceId);
    if (isValidObjectId(sid) && !storeInvoicesById.has(sid)) missingStoreInvoiceIds.add(sid);
    for (const id of Array.isArray(dc.unacceptedReturnInvoiceIds) ? dc.unacceptedReturnInvoiceIds : []) {
      const s = str(id);
      if (isValidObjectId(s) && !storeInvoicesById.has(s)) missingStoreInvoiceIds.add(s);
    }
  }
  if (missingStoreInvoiceIds.size) {
    const moreInvoices = await StoreSalesInvoice.find({
      _id: { $in: oids([...missingStoreInvoiceIds]) }, status: { $not: STORE_INACTIVE_STATUS },
    }).select(STORE_INVOICE_PROJECTION).lean();
    moreInvoices.forEach((inv) => storeInvoicesById.set(str(inv._id), inv));
  }

  const costByBarcodeId = new Map();
  for (const row of barcodeDocs) costByBarcodeId.set(str(row._id), netCostOf(row));

  const returnsById = new Map(returnDocs.map((r) => [str(r._id), r]));
  const salesReturnsById = new Map(salesRetDocs.map((r) => [str(r._id), r]));
  const salesInvoicesById = new Map(salesInvs.map((r) => [str(r._id), r]));

  const { rows, summary } = computeMovementProfits({
    movements,
    code: str(unit?.barcodeNo) || code,
    costByBarcodeId,
    fallbackCost: netCostOf(unit),
    invoicesById,
    invoicesByNo,
    returnsById,
    salesInvoicesById,
    salesReturnsById,
    storeInvoicesById,
    storeReturnsById,
    returnDcsById,
  });

  return { byIndex: rows, summary };
}

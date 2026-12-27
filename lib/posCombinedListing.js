import { isValidObjectId, Types } from 'mongoose';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import PosCounter from '@/models/PosCounter';
import PosReturn from '@/models/PosReturn';
import PosInvoice from '@/models/PosInvoice';
import SalesPerson from '@/models/SalesPerson';
import { Customer } from '@/lib/contacts';
import { readSort } from '@/lib/listSort';
import { cashierHistoryReturnOwnershipFilter } from '@/lib/posHistory';
import { SCREENS, ACTIONS, screenDenial } from '@/lib/screenPermission';
import { escapeRegex } from '@/lib/validate';
import { createPosFinancialSummary } from '@/lib/posFinancials';
export { activePosTransaction } from '@/lib/posFinancials';

const textFields = ['invoiceNo', 'transactionType', 'parentInvoice', 'salesChannel', 'cashierName', 'locationName', 'counterName', 'customerName', 'customerContact', 'salesPersonName'];
const sortFields = [...textFields, 'date', 'totalAmount', 'periodNet', 'totalItems'];
const oid = (id) => typeof id === 'string' && isValidObjectId(id) ? new Types.ObjectId(id) : id;
const number = (input) => ({ $convert: { input, to: 'double', onNull: 0, onError: 0 } });
const items = { $cond: [{ $isArray: '$items' }, '$items', []] };
const nonempty = (field) => ({ $cond: [{ $in: [{ $ifNull: [field, ''] }, ['']] }, null, field] });

// An exchange invoice carries its return lines as a deduction in its saved
// total. Add back those saved line values for gross sales before subtracting
// the actual return notes for the reporting period.
export const embeddedReturnValue = {
  $reduce: {
    input: items, initialValue: 0,
    in: { $add: ['$$value', { $cond: [
      { $eq: ['$$this.isReturn', true] },
      { $abs: number({ $ifNull: ['$$this.netAmount', '$$this.lineTotal'] }) },
      0,
    ] }] },
  },
};

const exchange = { $or: [
  { $ne: [{ $ifNull: ['$exchangeReturnId', null] }, null] },
  { $ne: [{ $ifNull: ['$exchangeReturnNo', ''] }, ''] },
  { $in: [true, { $ifNull: ['$items.isReturn', []] }] },
] };
const saleFinancialFields = {
  transactionType: { $cond: [exchange, 'EXCHANGE', 'SALE'] },
  grossAmount: { $ifNull: ['$exchangeReplacementAmount', { $add: [number('$totalAmount'), embeddedReturnValue] }] },
  settlementAmount: { $ifNull: ['$exchangeSettlementAmount', number('$totalAmount')] },
  parentInvoice: { $ifNull: ['$exchangeParentInvoiceNo', ''] },
  date: { $ifNull: ['$date', '$createdAt'] },
};

export function castPosListScope(filter) {
  const match = { ...filter };
  for (const key of ['businessId', 'locationId']) {
    const value = match[key];
    if (value?.$in) match[key] = { $in: value.$in.map(oid) };
    else if (value !== undefined) match[key] = oid(value);
  }
  return match;
}

export function addCashierSearch(filter, input, ownerField, nameField) {
  const value = input?.trim();
  if (!value) return;
  const condition = isValidObjectId(value)
    ? { [ownerField]: oid(value) }
    : { [nameField]: { $regex: escapeRegex(value), $options: 'i' } };
  filter.$and = [...(filter.$and || []), condition];
}

export function returnDateFilter(bounds) {
  return { $or: [{ date: bounds }, { date: null, createdAt: bounds }] };
}

export async function posReturnListFilter({ session, scope, params, invoiceSearch, dateBounds }) {
  const all = !scope.businessIds && session.role === 'Super Admin';
  const ids = all ? [] : scope.businessIds || (await Business.find().select('_id').lean()).map(({ _id }) => _id);
  const readable = await Promise.all(ids.map(async (id) => {
    const denied = await screenDenial({ session, screen: SCREENS.POS_RETURN, action: ACTIONS.READ, businessId: id });
    if (denied) return null;
    if (params.get('export') === '1') {
      const exportDenied = await screenDenial({ session, screen: SCREENS.POS_RETURN, action: ACTIONS.DOWNLOAD, businessId: id });
      if (exportDenied) return null;
    }
    return oid(id);
  }));
  const allowed = readable.filter(Boolean);
  // Unscoped Super Admin reports may include legacy notes missing a business.
  if (!all && !allowed.length) return null;
  const filter = {
    ...(await cashierHistoryReturnOwnershipFilter(session)),
    ...(!all ? { businessId: allowed.length === 1 ? allowed[0] : { $in: allowed } } : {}),
    ...(scope.locationFilter ? { locationId: scope.locationFilter } : {}),
    ...(params.get('finYear') ? { finYear: params.get('finYear') } : {}),
    ...(dateBounds ? returnDateFilter(dateBounds) : {}),
  };
  if (invoiceSearch.length) {
    filter.$and = invoiceSearch.map(({ invoiceNo }) => ({ $or: [{ invoiceNo }, { parentInvoice: invoiceNo }] }));
  }
  addCashierSearch(filter, params.get('cashier'), 'processedByUserId', 'processedBy');
  return castPosListScope(filter);
}

function lookup(Model, localField, as) {
  return { $lookup: { from: Model.collection.name, localField, foreignField: '_id', as } };
}

function customerName(path) {
  return { $ifNull: [nonempty(path + '.businessName'), nonempty({ $trim: {
    input: { $concat: [
      { $ifNull: [path + '.firstName', ''] }, ' ',
      { $ifNull: [path + '.middleName', ''] }, ' ',
      { $ifNull: [path + '.lastName', ''] },
    ] },
  } })] };
}

function sortPipeline(key) {
  switch (key) {
    case 'locationName':
      return [lookup(CompanyLocation, 'locationId', '_sortLocation'),
        { $set: { _sortValue: { $ifNull: [nonempty({ $first: '$_sortLocation.name' }), { $first: '$_sortLocation.businessPrintName' }, ''] } } }];
    case 'counterName':
      return [lookup(PosCounter, 'counterId', '_sortCounter'), { $set: { _sortValue: { $first: '$_sortCounter.counterName' } } }];
    case 'customerName':
    case 'customerContact':
      return [
        lookup(Customer, 'customerId', '_sortCustomer'),
        { $set: { _sortCustomer: { $first: '$_sortCustomer' } } },
        { $set: { _sortValue: key === 'customerName'
          ? { $ifNull: [nonempty('$customerName'), customerName('$_sortCustomer'), customerName('$customerSnapshot'), 'Walk-in Customer'] }
          : { $ifNull: [nonempty('$customerContact'), '$_sortCustomer.billingMobile', '$customerSnapshot.billingMobile', ''] } } },
      ];
    case 'salesPersonName':
      return [lookup(SalesPerson, '_lineSalesPeople', '_sortPeople'), { $set: { _sortValue: {
        $reduce: {
          input: '$_lineSalesPeople', initialValue: '',
          in: { $let: {
            vars: { name: { $first: { $map: {
              input: { $filter: { input: '$_sortPeople', as: 'person', cond: { $eq: ['$$person._id', '$$this'] } } },
              as: 'person', in: '$$person.name',
            } } } },
            in: { $cond: [nonempty('$$name'), { $concat: ['$$value', { $cond: [{ $eq: ['$$value', ''] }, '', ', '] }, '$$name'] }, '$$value'] },
          } },
        },
      } } }];
    case 'salesChannel':
      return [{ $set: { _sortValue: { $cond: [{ $eq: ['$salesChannel', 'instagram'] }, 'Instagram', 'Offline Store'] } } }];
    default:
      return [{ $set: { _sortValue: '$' + key } }];
  }
}

export function combinedPosPage(salesFilter, returnsFilter, params, page, perPage, countOnly = false) {
  const { key, dir } = readSort(params, sortFields) || { key: 'date', dir: -1 };
  const saleFields = {
    ...saleFinancialFields,
    cashierName: { $ifNull: ['$createdByName', '$createdBy', ''] },
    totalItems: { $size: items },
  };
  const salesMatch = castPosListScope(salesFilter);
  const pipeline = [{ $match: salesMatch }, { $set: saleFields }, { $set: {
    totalAmount: { $cond: [{ $eq: ['$transactionType', 'EXCHANGE'] },
      { $round: [{ $subtract: ['$grossAmount', { $cond: [
        { $gt: ['$exchangeCreditAmount', 0] }, '$exchangeCreditAmount', embeddedReturnValue,
      ] }] }, 2] }, '$totalAmount'] },
  } }];
  if (!countOnly) {
    if (returnsFilter) pipeline.push({ $lookup: {
      from: PosReturn.collection.name, localField: '_id', foreignField: 'exchangeInvoiceId',
      pipeline: [{ $match: returnsFilter }, { $project: { totalAmount: 1 } }], as: '_periodReturns',
    } });
    pipeline.push({ $set: { periodNet: { $cond: [
      { $eq: ['$transactionType', 'EXCHANGE'] },
      { $round: [{ $subtract: [
        '$grossAmount',
        { $cond: [
          { $gt: [{ $size: { $ifNull: ['$_periodReturns', []] } }, 0] },
          { $sum: { $map: {
            input: '$_periodReturns', as: 'note', in: { $abs: number('$$note.totalAmount') },
          } } },
          { $cond: [{ $gt: ['$exchangeCreditAmount', 0] }, '$exchangeCreditAmount', embeddedReturnValue] },
        ] },
      ] }, 2] },
      { $round: [number('$totalAmount'), 2] },
    ] } } }, { $unset: '_periodReturns' });
  }
  if (returnsFilter) pipeline.push({ $unionWith: {
    coll: PosReturn.collection.name,
    pipeline: [{ $match: returnsFilter }, { $lookup: {
      from: PosInvoice.collection.name, localField: 'exchangeInvoiceId', foreignField: '_id',
      pipeline: [{ $match: salesMatch }, { $project: { _id: 1 } }], as: '_matchingExchange',
    } }, { $match: { '_matchingExchange.0': { $exists: false } } }, { $unset: '_matchingExchange' }, { $set: {
      transactionType: { $literal: 'RETURN' },
      date: { $ifNull: ['$date', '$createdAt'] },
      cashierName: { $ifNull: ['$processedBy', ''] },
      counterId: '$processedCounterId',
      totalAmount: { $multiply: [-1, { $abs: number('$totalAmount') }] },
      periodNet: { $multiply: [-1, { $abs: number('$totalAmount') }] },
      totalItems: { $ifNull: ['$returnedCount', { $size: items }] },
    } }],
  } });
  const selected = params.get('export') === '1' ? params.get('selectedTransaction') : null;
  if (selected && isValidObjectId(selected)) pipeline.push({ $match: { _id: oid(selected) } });
  if (countOnly) return [...pipeline, { $count: 'count' }];
  if (key === 'salesPersonName') pipeline.push({ $set: {
    _lineSalesPeople: { $reduce: {
      input: { $map: {
        input: items, as: 'item',
        in: { $convert: { input: '$$item.salesPerson', to: 'objectId', onNull: null, onError: null } },
      } },
      initialValue: [],
      in: { $cond: [{ $in: ['$$this', '$$value'] }, '$$value', { $concatArrays: ['$$value', ['$$this']] }] },
    } },
  } });
  return [
    ...pipeline, ...sortPipeline(key),
    { $set: { _sortEmpty: { $in: [{ $ifNull: ['$_sortValue', ''] }, ['']] } } },
    { $sort: { _sortEmpty: 1, _sortValue: dir, createdAt: key === 'date' ? dir : -1, _id: 1, transactionType: 1 } },
    { $skip: (page - 1) * perPage },
    { $limit: perPage },
    { $unset: ['_sortValue', '_sortEmpty', '_sortCustomer', '_sortLocation', '_sortCounter', '_lineSalesPeople', '_sortPeople'] },
  ];
}

export async function summarizePosTransactions(salesFilter, returnsFilter) {
  const summary = createPosFinancialSummary();
  const sales = PosInvoice.aggregate([
    { $match: castPosListScope(salesFilter) }, { $set: saleFinancialFields },
    ...(returnsFilter ? [{ $lookup: {
      from: PosReturn.collection.name, localField: 'exchangeReturnId', foreignField: '_id',
      pipeline: [{ $match: returnsFilter }, { $project: { refundAmount: 1, refundMode: 1, date: { $ifNull: ['$date', '$createdAt'] } } }],
      as: '_linkedReturn',
    } }] : []),
    { $project: { transactionType: 1, grossAmount: 1, settlementAmount: 1, billingType: 1, paid: 1,
      date: 1, payments: 1, exchangeRefundPayments: 1, linkedReturn: { $first: '$_linkedReturn' },
      'items.isReturn': 1, 'items.qty': 1, 'items.uom': 1, 'items.uomType': 1 } },
  ]).cursor({ batchSize: 500 });
  const returns = returnsFilter && PosReturn.find(returnsFilter)
    .select('totalAmount refundAmount refundMode refundPayments items.qty items.uom items.uomType').lean().cursor({ batchSize: 500 });
  await Promise.all([
    (async () => { for await (const sale of sales) summary.sale(sale); })(),
    (async () => { if (returns) for await (const note of returns) summary.returnNote(note); })(),
  ]);
  return summary.result();
}

import { isValidObjectId, Types } from 'mongoose';
import { Customer } from '@/lib/contacts';
import CompanyLocation from '@/models/CompanyLocation';
import PosInvoice from '@/models/PosInvoice';
import SalesInvoice from '@/models/SalesInvoice';
import { resolveAuthorizedScope } from '@/lib/locationAccess';
import { escapeRegex } from '@/lib/validate';

const excludedDocument = {
  $and: [
    { status: { $not: { $regex: '^(cancelled|canceled|draft|deleted)$', $options: 'i' } } },
    { isCancelled: { $ne: true } },
    { isDeleted: { $ne: true } },
    { deletedAt: { $in: [null] } },
  ],
};

const number = (input) => ({ $convert: { input, to: 'double', onError: 0, onNull: 0 } });

const lineValue = (line) => number({
  $ifNull: [
    {
      $ifNull: [
        line + '.netAmount',
        { $ifNull: [line + '.Net Amount', { $ifNull: [line + '.beforeTax', line + '.Before Tax'] }] },
      ],
    },
    {
      $multiply: [
        number({ $ifNull: [line + '.rate', { $ifNull: [line + '.rsp', line + '.Rate'] }] }),
        number(line + '.qty'),
      ],
    },
  ],
});

const lineGst = (line) => number({ $ifNull: [line + '.gst', line + '.GST'] });
const lineTax = (line) => {
  const gross = lineValue(line);
  return {
    $subtract: [
      gross,
      {
        $divide: [
          gross,
          { $add: [1, { $divide: [lineGst(line), 100] }] },
        ],
      },
    ],
  };
};
const lineTaxable = (line) => ({ $subtract: [lineValue(line), lineTax(line)] });

const posTaxable = {
  $reduce: {
    input: { $cond: [{ $isArray: '$items' }, '$items', []] },
    initialValue: 0,
    in: { $add: ['$$value', lineTaxable('$$this')] },
  },
};

const posTax = {
  $reduce: {
    input: { $cond: [{ $isArray: '$items' }, '$items', []] },
    initialValue: 0,
    in: { $add: ['$$value', lineTax('$$this')] },
  },
};

function dateExpression(sp) {
  const from = sp.get('fromDate');
  const to = sp.get('toDate');
  const range = {};
  if (from) range.$gte = new Date(from);
  if (to) range.$lte = new Date(to + 'T23:59:59.999');
  return Object.keys(range).length
    ? { $expr: { $and: Object.entries(range).map(([op, date]) => ({ [op]: [{ $ifNull: ['$date', '$createdAt'] }, date] })) } }
    : {};
}

export function reportRequest(sp, { requireCustomer = true } = {}) {
  const business = sp.get('business');
  const customerId = sp.get('customerId');
  if (!business || !isValidObjectId(business)) {
    return { error: 'A valid company is required.', status: 400 };
  }
  if (requireCustomer && (!customerId || !isValidObjectId(customerId))) {
    return { error: 'A valid customer is required.', status: 400 };
  }

  const location = sp.get('location');
  if (location && !isValidObjectId(location)) {
    return { error: 'Invalid location filter.', status: 400 };
  }
  const finYear = sp.get('finYear') || '';
  const fromDate = sp.get('fromDate');
  const toDate = sp.get('toDate');
  for (const value of [fromDate, toDate].filter(Boolean)) {
    if (Number.isNaN(Date.parse(value))) return { error: 'Invalid date filter.', status: 400 };
  }
  if (fromDate && toDate && new Date(fromDate) > new Date(toDate)) {
    return { error: 'Date From cannot be after Date To.', status: 400 };
  }

  return {
    businessId: new Types.ObjectId(business),
    customerId: customerId && isValidObjectId(customerId) ? new Types.ObjectId(customerId) : null,
    locationId: location ? new Types.ObjectId(location) : null,
    finYear,
    billNo: String(sp.get('billNo') || '').trim(),
    itemSearch: String(sp.get('itemSearch') || '').trim(),
    dateMatch: dateExpression(sp),
  };
}

export async function authorizedReportRequest(session, sp, opts = {}) {
  const base = reportRequest(sp, opts);
  if (base.error) return base;
  const auth = await resolveAuthorizedScope(session, {
    businessId: String(base.businessId),
    locationId: sp.get('location') || '',
    asObjectId: true,
  });
  if (!auth.ok) {
    return { error: auth.error, status: auth.status || 403, code: auth.code };
  }
  return {
    ...base,
    locationFilter: auth.locationFilter,
    locationId: auth.locationId || null,
  };
}

export async function customerInBusiness(customerId, businessId) {
  /* contacts are shared across branches - the customer need only exist;
     the report's own invoice query keeps the business scope */
  return Customer.findOne({ _id: customerId })
    .select('_id businessName shortName contactId prefix firstName middleName lastName billingMobile billingState gstNo')
    .lean();
}

export function invoiceMatch({ businessId, customerId, locationFilter, locationId, finYear, dateMatch }) {
  const loc = locationFilter ?? locationId;
  return {
    businessId,
    customerId,
    ...(loc ? { locationId: loc } : {}),
    ...(finYear ? { finYear } : {}),
    ...excludedDocument,
    ...dateMatch,
  };
}

const salesBillStage = (match) => [
  { $match: match },
  {
    $project: {
      source: { $literal: 'sales' },
      _id: 1,
      locationId: 1,
      date: '$createdAt',
      invNo: '$salesInvoiceNo',
      billValue: { $ifNull: ['$netValue', 0] },
      taxableValue: { $ifNull: ['$taxableValue', posTaxable] },
      tax: {
        $subtract: [
          { $ifNull: ['$netValue', 0] },
          { $ifNull: ['$taxableValue', posTaxable] },
        ],
      },
    },
  },
];

const posBillStage = (match) => [
  { $match: match },
  {
    $project: {
      source: { $literal: 'pos' },
      _id: 1,
      locationId: 1,
      date: { $ifNull: ['$date', '$createdAt'] },
      invNo: '$invoiceNo',
      billValue: { $ifNull: ['$totalAmount', 0] },
      taxableValue: posTaxable,
      tax: posTax,
    },
  },
];

export function billPipeline(scope) {
  const match = invoiceMatch(scope);
  const billNo = String(scope.billNo || '').trim();
  const itemSearch = String(scope.itemSearch || '').trim();
  const postFilter = {};
  if (billNo) postFilter.invNo = { $regex: escapeRegex(billNo), $options: 'i' };
  const itemMatchStage = itemSearch
    ? [{
      $match: {
        items: {
          $elemMatch: {
            $or: [
              { itemCode: { $regex: escapeRegex(itemSearch), $options: 'i' } },
              { code: { $regex: escapeRegex(itemSearch), $options: 'i' } },
              { 'Item Code': { $regex: escapeRegex(itemSearch), $options: 'i' } },
              { itemName: { $regex: escapeRegex(itemSearch), $options: 'i' } },
              { name: { $regex: escapeRegex(itemSearch), $options: 'i' } },
              { 'Item Name': { $regex: escapeRegex(itemSearch), $options: 'i' } },
            ],
          },
        },
      },
    }]
    : [];
  return [
    ...itemMatchStage,
    ...salesBillStage(match),
    { $unionWith: { coll: PosInvoice.collection.name, pipeline: [...itemMatchStage, ...posBillStage(match)] } },
    ...(Object.keys(postFilter).length ? [{ $match: postFilter }] : []),
  ];
}

const itemFields = {
  itemCode: { $ifNull: ['$items.itemCode', { $ifNull: ['$items.code', { $ifNull: ['$items.Item Code', ''] }] }] },
  itemName: { $ifNull: ['$items.itemName', { $ifNull: ['$items.name', { $ifNull: ['$items.Item Name', ''] }] }] },
  qty: number({ $ifNull: ['$items.qty', { $ifNull: ['$items.QTY', '$items.Qty'] }] }),
  rate: number({ $ifNull: ['$items.rate', { $ifNull: ['$items.rsp', '$items.Rate'] }] }),
};

function salesItems(match) {
  return [
    { $match: match },
    {
      $addFields: {
        __items: { $cond: [{ $isArray: '$items' }, '$items', []] },
      },
    },
    {
      $addFields: {
        __itemsSum: {
          $reduce: {
            input: '$__items',
            initialValue: 0,
            in: { $add: ['$$value', lineValue('$$this')] },
          },
        },
        __invoiceTax: {
          $subtract: [
            { $ifNull: ['$netValue', 0] },
            { $ifNull: ['$taxableValue', 0] },
          ],
        },
      },
    },
    { $unwind: { path: '$__items', includeArrayIndex: 'lineIndex' } },
    {
      $addFields: {
        __lineValue: lineValue('$__items'),
        __lineTax: {
          $add: [
            number({ $ifNull: ['$__items.igstAmount', '$__items.IGST Amount'] }),
            number({ $ifNull: ['$__items.cgstAmount', '$__items.CGST Amount'] }),
            number({ $ifNull: ['$__items.sgstAmount', '$__items.SGST Amount'] }),
          ],
        },
      },
    },
    {
      $addFields: {
        __lineTax: {
          $cond: [
            { $gt: ['$__lineTax', 0] },
            '$__lineTax',
            {
              $cond: [
                { $ne: ['$__invoiceTax', 0] },
                {
                  $cond: [
                    { $gt: ['$__itemsSum', 0] },
                    { $multiply: ['$__invoiceTax', { $divide: ['$__lineValue', '$__itemsSum'] }] },
                    0,
                  ],
                },
                lineTax('$__items'),
              ],
            },
          ],
        },
      },
    },
    {
      $project: {
        source: { $literal: 'sales' },
        _id: 1,
        locationId: 1,
        date: '$createdAt',
        invNo: '$salesInvoiceNo',
        ...itemFields,
        lineIndex: 1,
        tax: '$__lineTax',
        amount: '$__lineValue',
        taxableValue: { $subtract: ['$__lineValue', '$__lineTax'] },
      },
    },
  ];
}

function posItems(match) {
  return [
    { $match: match },
    { $unwind: { path: '$items', includeArrayIndex: 'lineIndex' } },
    {
      $addFields: {
        __lineValue: lineValue('$items'),
        __lineTaxable: lineTaxable('$items'),
        __lineTax: lineTax('$items'),
      },
    },
    {
      $project: {
        source: { $literal: 'pos' },
        _id: 1,
        locationId: 1,
        date: { $ifNull: ['$date', '$createdAt'] },
        invNo: '$invoiceNo',
        ...itemFields,
        lineIndex: 1,
        taxableValue: '$__lineTaxable',
        tax: '$__lineTax',
        amount: '$__lineValue',
      },
    },
  ];
}

export function itemPipeline(scope) {
  const match = invoiceMatch(scope);
  const billNo = String(scope.billNo || '').trim();
  const itemSearch = String(scope.itemSearch || '').trim();
  const postFilter = {};
  if (billNo) postFilter.invNo = { $regex: escapeRegex(billNo), $options: 'i' };
  if (itemSearch) {
    const rx = { $regex: escapeRegex(itemSearch), $options: 'i' };
    postFilter.$or = [{ itemCode: rx }, { itemName: rx }];
  }
  return [
    ...salesItems(match),
    { $unionWith: { coll: PosInvoice.collection.name, pipeline: posItems(match) } },
    ...(Object.keys(postFilter).length ? [{ $match: postFilter }] : []),
  ];
}

export async function locationNames(rows) {
  const ids = [...new Set(rows.map((row) => String(row.locationId || '')).filter(Boolean))]
    .filter(isValidObjectId)
    .map((id) => new Types.ObjectId(id));
  if (!ids.length) return new Map();
  const locations = await CompanyLocation.find({ _id: { $in: ids } }).select('_id name').lean();
  return new Map(locations.map((location) => [String(location._id), location.name || '']));
}

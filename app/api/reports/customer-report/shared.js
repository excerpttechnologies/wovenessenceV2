import { isValidObjectId, Types } from 'mongoose';
import { Customer } from '@/lib/contacts';
import CompanyLocation from '@/models/CompanyLocation';
import PosInvoice from '@/models/PosInvoice';
import PosReturn from '@/models/PosReturn';
import SalesInvoice from '@/models/SalesInvoice';
import { resolveAuthorizedScope } from '@/lib/locationAccess';
import { escapeRegex } from '@/lib/validate';

export const excludedDocument = {
  $and: [
    { status: { $not: { $regex: '^(cancelled|canceled|draft|deleted)$', $options: 'i' } } },
    { isCancelled: { $ne: true } },
    { isDeleted: { $ne: true } },
    { deletedAt: { $in: [null] } },
  ],
};

const number = (input) => ({ $convert: { input, to: 'double', onError: 0, onNull: 0 } });

const lineQtyExpr = (line) => {
  const raw = number({ $ifNull: [line + '.qty', { $ifNull: [line + '.QTY', line + '.Qty'] }] });
  return {
    $cond: [{ $eq: [line + '.isReturn', true] }, { $multiply: [-1, raw] }, raw],
  };
};

const lineValue = (line) => {
  const raw = number({
    $ifNull: [
      {
        $ifNull: [
          line + '.netAmount',
          { $ifNull: [line + '.Net Amount', { $ifNull: [line + '.beforeTax', line + '.Before Tax'] }] },
        ],
      },
      {
        $multiply: [
          number({ $ifNull: [line + '.rate', { $ifNull: [line + '.rsp', { $ifNull: [line + '.price', line + '.Rate'] }] }] }),
          number({ $ifNull: [line + '.qty', { $ifNull: [line + '.QTY', { $ifNull: [line + '.Qty', 1] }] }] }),
        ],
      },
    ],
  });
  return {
    $cond: [{ $eq: [line + '.isReturn', true] }, { $multiply: [-1, raw] }, raw],
  };
};

const lineGst = (line) => number({ $ifNull: [line + '.gst', { $ifNull: [line + '.gstPct', { $ifNull: [line + '.GST', line + '.GST %'] }] }] });

const lineTaxable = (line) => {
  const stored = {
    $ifNull: [
      line + '.taxableValue',
      { $ifNull: [line + '.taxableAmount', null] },
    ],
  };
  const gross = lineValue(line);
  const computed = {
    $cond: [
      { $gt: [lineGst(line), 0] },
      { $divide: [gross, { $add: [1, { $divide: [lineGst(line), 100] }] }] },
      gross,
    ],
  };
  const rawStored = number(stored);
  const signedStored = {
    $cond: [{ $eq: [line + '.isReturn', true] }, { $multiply: [-1, rawStored] }, rawStored],
  };
  return {
    $cond: [{ $ne: [stored, null] }, signedStored, computed],
  };
};

const lineTax = (line) => {
  const storedTax = {
    $add: [
      number({ $ifNull: [line + '.igstAmount', line + '.IGST Amount'] }),
      number({ $ifNull: [line + '.cgstAmount', line + '.CGST Amount'] }),
      number({ $ifNull: [line + '.sgstAmount', line + '.SGST Amount'] }),
    ],
  };
  const altStoredTax = number({
    $ifNull: [
      line + '.taxAmount',
      { $ifNull: [line + '.Tax Amount', { $ifNull: [line + '.gstAmount', line + '.GST Amount'] }] },
    ],
  });
  const computedTax = { $subtract: [lineValue(line), lineTaxable(line)] };
  const rawTax = {
    $cond: [
      { $gt: [{ $abs: storedTax }, 0] },
      storedTax,
      {
        $cond: [
          { $gt: [{ $abs: altStoredTax }, 0] },
          altStoredTax,
          null,
        ],
      },
    ],
  };
  return {
    $cond: [
      { $ne: [rawTax, null] },
      { $cond: [{ $eq: [line + '.isReturn', true] }, { $multiply: [-1, rawTax] }, rawTax] },
      computedTax,
    ],
  };
};

const posQty = {
  $reduce: {
    input: { $cond: [{ $isArray: '$items' }, '$items', []] },
    initialValue: 0,
    in: { $add: ['$$value', lineQtyExpr('$$this')] },
  },
};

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

export function parseIstDate(value, endOfDay = false) {
  const raw = String(value || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const [year, month, day] = raw.split('-').map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(check.getTime())
    || check.getUTCFullYear() !== year
    || check.getUTCMonth() !== month - 1
    || check.getUTCDate() !== day
  ) return null;

  const istOffsetMinutes = 330;
  const endMinutes = endOfDay ? 24 * 60 - 1 : 0;
  return new Date(Date.UTC(year, month - 1, day, 0, endMinutes - istOffsetMinutes, endOfDay ? 59 : 0, endOfDay ? 999 : 0));
}

function dateExpression(sp, dateField = { $ifNull: ['$date', '$createdAt'] }) {
  const from = sp.get('fromDate');
  const to = sp.get('toDate');
  const conditions = [];
  if (from) {
    const start = parseIstDate(from, false) || new Date(from);
    conditions.push({ $gte: [dateField, start] });
  }
  if (to) {
    const end = parseIstDate(to, true) || new Date(to + 'T23:59:59.999');
    conditions.push({ $lte: [dateField, end] });
  }
  return conditions.length ? { $expr: { $and: conditions } } : {};
}

export function reportRequest(sp, { requireCustomer = false } = {}) {
  const business = sp.get('business');
  const customerId = sp.get('customerId');
  if (!business || !isValidObjectId(business)) {
    return { error: 'A valid company is required.', status: 400 };
  }
  if (requireCustomer && (!customerId || !isValidObjectId(customerId))) {
    return { error: 'A valid customer is required.', status: 400 };
  }
  if (customerId && !isValidObjectId(customerId)) {
    return { error: 'Invalid customer filter.', status: 400 };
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
    finYear: sp.get('allTime') === '1' ? '' : finYear,
    billNo: String(sp.get('billNo') || '').trim(),
    itemSearch: String(sp.get('itemSearch') || '').trim(),
    q: String(sp.get('q') || '').trim(),
    dateMatch: dateExpression(sp),
    salesDateMatch: dateExpression(sp, '$createdAt'),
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
    access: auth.access,
    locationFilter: auth.locationFilter,
    locationId: auth.locationId || null,
  };
}

export async function customerInBusiness(customerId) {
  return Customer.findOne({ _id: customerId })
    .select('_id businessName shortName contactId prefix firstName middleName lastName billingMobile billingAlternateContactNumber billingEmail billingCity billingState billingAddressLine1 billingAddressLine2 billingZipCode gstNo status')
    .lean();
}

export function invoiceMatch({ businessId, customerId, locationFilter, locationId, finYear, dateMatch }, { ignoreDate = false } = {}) {
  const loc = locationFilter ?? locationId;
  return {
    businessId,
    ...(customerId ? { customerId } : {}),
    ...(loc ? { locationId: loc } : {}),
    ...(finYear ? { finYear } : {}),
    ...excludedDocument,
    ...(ignoreDate ? {} : dateMatch),
  };
}

const salesBillStage = (match) => [
  { $match: match },
  {
    $project: {
      source: { $literal: 'sales' },
      _id: 1,
      customerId: 1,
      locationId: 1,
      date: '$createdAt',
      invNo: '$salesInvoiceNo',
      qty: posQty,
      billValue: number({ $ifNull: ['$netValue', 0] }),
      roundOff: number({ $ifNull: ['$roundOff', 0] }),
      taxableValue: { $ifNull: ['$taxableValue', posTaxable] },
      tax: {
        $cond: [
          {
            $gt: [
              { $add: [number({ $ifNull: ['$cgstTotal', 0] }), number({ $ifNull: ['$sgstTotal', 0] })] },
              0,
            ],
          },
          { $add: [number({ $ifNull: ['$cgstTotal', 0] }), number({ $ifNull: ['$sgstTotal', 0] })] },
          {
            $cond: [
              { $gt: [{ $abs: posTax }, 0] },
              posTax,
              {
                $subtract: [
                  { $subtract: [number({ $ifNull: ['$netValue', 0] }), number({ $ifNull: ['$roundOff', 0] })] },
                  { $ifNull: ['$taxableValue', posTaxable] },
                ],
              },
            ],
          },
        ],
      },
      paid: { $literal: 0 },
      due: { $literal: 0 },
    },
  },
];

const posBillStage = (match) => [
  { $match: match },
  {
    $project: {
      source: { $literal: 'pos' },
      _id: 1,
      customerId: 1,
      locationId: 1,
      date: { $ifNull: ['$date', '$createdAt'] },
      invNo: '$invoiceNo',
      qty: posQty,
      billValue: number({ $ifNull: ['$totalAmount', 0] }),
      roundOff: number({ $ifNull: ['$roundOff', 0] }),
      taxableValue: posTaxable,
      tax: posTax,
      paid: number({ $ifNull: ['$paid', 0] }),
      due: number({ $ifNull: ['$sellDue', 0] }),
    },
  },
];

export function billPipeline(scope, opts = {}) {
  const match = invoiceMatch(scope, opts);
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
    ...salesBillStage({ ...match, ...(itemMatchStage.length ? itemMatchStage[0].$match : {}) }),
    {
      $unionWith: {
        coll: PosInvoice.collection.name,
        pipeline: posBillStage({ ...match, ...(itemMatchStage.length ? itemMatchStage[0].$match : {}) }),
      },
    },
    ...(Object.keys(postFilter).length ? [{ $match: postFilter }] : []),
  ];
}

export function returnMatch(scope) {
  const loc = scope.locationFilter ?? scope.locationId;
  return {
    businessId: scope.businessId,
    ...(scope.customerId ? { customerId: scope.customerId } : {}),
    ...(loc ? { locationId: loc } : {}),
    ...(scope.finYear ? { finYear: scope.finYear } : {}),
    ...excludedDocument,
    ...scope.dateMatch,
  };
}

export function posReturnPipeline(scope) {
  const match = returnMatch(scope);
  return [
    { $match: match },
    {
      $project: {
        _id: 1,
        customerId: 1,
        locationId: 1,
        date: { $ifNull: ['$date', '$createdAt'] },
        invNo: '$invoiceNo',
        returnValue: number({ $ifNull: ['$totalAmount', 0] }),
        taxableValue: number({ $ifNull: ['$taxableAmount', 0] }),
        tax: number({ $ifNull: ['$taxAmount', 0] }),
        refundAmount: number({ $ifNull: ['$refundAmount', 0] }),
        qty: number({ $ifNull: ['$returnedQty', '$returnedCount'] }),
      },
    },
  ];
}

export { PosReturn };

const itemFields = {
  itemCode: { $ifNull: ['$items.itemCode', { $ifNull: ['$items.code', { $ifNull: ['$items.Item Code', ''] }] }] },
  itemName: { $ifNull: ['$items.itemName', { $ifNull: ['$items.name', { $ifNull: ['$items.Item Name', ''] }] }] },
  qty: lineQtyExpr('$items'),
  rate: number({ $ifNull: ['$items.rate', { $ifNull: ['$items.rsp', { $ifNull: ['$items.price', '$items.Rate'] }] }] }),
};

function salesItems(match) {
  return [
    { $match: match },
    { $addFields: { __items: { $cond: [{ $isArray: '$items' }, '$items', []] } } },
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
          $cond: [
            { $gt: [{ $add: [number({ $ifNull: ['$cgstTotal', 0] }), number({ $ifNull: ['$sgstTotal', 0] })] }, 0] },
            { $add: [number({ $ifNull: ['$cgstTotal', 0] }), number({ $ifNull: ['$sgstTotal', 0] })] },
            {
              $subtract: [
                { $subtract: [number({ $ifNull: ['$netValue', 0] }), number({ $ifNull: ['$roundOff', 0] })] },
                number({ $ifNull: ['$taxableValue', 0] }),
              ],
            },
          ],
        },
      },
    },
    { $unwind: { path: '$__items', includeArrayIndex: 'lineIndex' } },
    {
      $addFields: {
        __lineValue: lineValue('$__items'),
        __rawLineTax: lineTax('$__items'),
      },
    },
    {
      $addFields: {
        __lineTax: {
          $cond: [
            { $gt: [{ $abs: '$__rawLineTax' }, 0] },
            '$__rawLineTax',
            {
              $cond: [
                { $and: [{ $gt: [{ $abs: '$__invoiceTax' }, 0] }, { $gt: ['$__itemsSum', 0] }] },
                { $multiply: ['$__invoiceTax', { $divide: ['$__lineValue', '$__itemsSum'] }] },
                0,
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
        customerId: 1,
        locationId: 1,
        date: '$createdAt',
        invNo: '$salesInvoiceNo',
        itemCode: { $ifNull: ['$__items.itemCode', { $ifNull: ['$__items.code', { $ifNull: ['$__items.Item Code', ''] }] }] },
        itemName: { $ifNull: ['$__items.itemName', { $ifNull: ['$__items.name', { $ifNull: ['$__items.Item Name', ''] }] }] },
        qty: lineQtyExpr('$__items'),
        rate: number({ $ifNull: ['$__items.rate', { $ifNull: ['$__items.rsp', { $ifNull: ['$__items.price', '$__items.Rate'] }] }] }),
        lineIndex: 1,
        taxableValue: { $subtract: ['$__lineValue', '$__lineTax'] },
        tax: '$__lineTax',
        amount: '$__lineValue',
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
        customerId: 1,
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

export function formatCustomerDisplayName(customer) {
  if (!customer) return '';
  const fullName = [customer.prefix, customer.firstName, customer.middleName, customer.lastName]
    .filter(Boolean)
    .join(' ')
    .trim();
  return customer.businessName || fullName || customer.shortName || '';
}

export async function customerLookup(rows) {
  const ids = [...new Set(rows.map((r) => String(r.customerId || '')).filter(Boolean))]
    .filter(isValidObjectId)
    .map((id) => new Types.ObjectId(id));
  if (!ids.length) return new Map();
  const customers = await Customer.find({ _id: { $in: ids } })
    .select('_id businessName shortName contactId prefix firstName middleName lastName billingMobile billingState billingCity gstNo')
    .lean();
  return new Map(customers.map((c) => [String(c._id), c]));
}

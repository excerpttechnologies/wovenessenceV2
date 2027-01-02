import { istDateRange, istDateString, utcDayNumber } from './stockAge.js';

export function ageBound(value) {
  if (value == null || value === '') return null;
  if (!/^\d+$/.test(String(value))) return NaN;
  const age = Number(value);
  return Number.isSafeInteger(age) ? age : NaN;
}

export function validateStockAgeSlabs(input) {
  if (!Array.isArray(input) || input.length > 100) throw new Error('Enter up to 100 stock age slabs.');
  const slabs = input.map((row, index) => {
    const minAge = ageBound(row?.minAge);
    const maxAge = row?.noMaximumStockAge === true ? null : ageBound(row?.maxAge);
    const percentage = String(row?.incentivePercentage ?? '');
    const incentivePercentage = Number(percentage);
    if (minAge === null || !Number.isSafeInteger(minAge)) throw new Error(`Slab ${index + 1} needs a whole Stock Age From of zero or more.`);
    if (row?.noMaximumStockAge !== true && (!Number.isSafeInteger(maxAge) || maxAge < minAge)) {
      throw new Error(`Slab ${index + 1} needs a whole Stock Age To at least as large as Stock Age From, or No Maximum Age.`);
    }
    if (!/^\d+(\.\d{1,2})?$/.test(percentage) || incentivePercentage < 0.01 || incentivePercentage > 100) {
      throw new Error(`Slab ${index + 1} needs an incentive percentage from 0.01 to 100 with up to two decimal places.`);
    }
    return { minAge, maxAge, incentivePercentage };
  }).sort((left, right) => left.minAge - right.minAge);

  if (slabs.some((slab, index) => index > 0 && slab.minAge <= (slabs[index - 1].maxAge ?? Infinity))) {
    throw new Error('Stock age slabs cannot overlap. Only the final slab can have No Maximum Age.');
  }
  return slabs;
}

export function stockAgeAtSale(stockDate, saleDate) {
  const validType = typeof stockDate === 'string' || stockDate instanceof Date;
  const stockDay = validType ? utcDayNumber(stockDate) : null;
  const saleDay = utcDayNumber(saleDate);
  if (stockDay === null) return { stockAge: null, issue: stockDate ? 'invalid-stock-date' : 'missing-stock-date' };
  if (saleDay === null) return { stockAge: null, issue: 'invalid-sale-date' };
  if (stockDay > saleDay) return { stockAge: null, issue: 'stock-date-after-sale' };
  return { stockAge: saleDay - stockDay, issue: '' };
}

export function matchingStockAgeSlab(slabs, age) {
  if (age == null) return null;
  return slabs?.find((slab) => age >= slab.minAge && (slab.maxAge === null || age <= slab.maxAge)) || null;
}

export function schemeLookupTime(saleDate, issuedAt) {
  const day = istDateString(saleDate);
  return day && Number.isFinite(issuedAt.getTime()) ? new Date(Math.min(istDateRange(day, day).end.getTime(), issuedAt.getTime())) : null;
}

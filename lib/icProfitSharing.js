import { isValidObjectId } from 'mongoose';
import Business from '@/models/Business';
import BusinessContact from '@/models/BusinessContact';
import ContactType from '@/models/ContactType';
import Hsn from '@/models/Hsn';
import Item from '@/models/Item';
import Tax from '@/models/Tax';
import { Customer } from '@/lib/contacts';
import { isB2BInterstoreContactTypeName } from '@/lib/customerContactType';
import { pickTaxSlab, slabGstPercent } from '@/lib/hsnGst';
import { escapeRegex } from '@/lib/validate';
import {
  PROFIT_SHARE_RATE_ROUNDING,
  ProfitSharePricingError,
  computeProfitShareRate,
  isProfitSharingPriceList,
  roundMoney,
  validateProfitShareConfig,
} from '@/lib/profitSharePricing';

const r2 = roundMoney;
const cleanStr = (v) => String(v ?? '').trim();

function posNum(v) {
  if (v === null || v === undefined || cleanStr(v) === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function nonNegNum(v) {
  if (v === null || v === undefined || cleanStr(v) === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function customerDisplayName(customer) {
  if (!customer) return '';
  const biz = cleanStr(customer.businessName);
  if (biz) return biz;
  return [customer.prefix, customer.firstName, customer.middleName, customer.lastName]
    .map(cleanStr)
    .filter(Boolean)
    .join(' ');
}

/**
 * Resolve the receiving Customer Contact for an Inter-Company DC.
 * Checks explicit `customerId`, then `BusinessContact` mapping, then GSTIN /
 * Business Name matching across Customer contacts (preferring B2B Interstore
 * customers under `fromBusinessId`).
 */
export async function resolveReceivingCustomer({
  fromBusinessId = null,
  toBusinessId = null,
  customerId = null,
} = {}) {
  let customer = null;

  if (customerId && isValidObjectId(String(customerId))) {
    customer = await Customer.findOne({
      _id: customerId,
      contactKind: 'Customer',
    }).lean();
  }

  if (!customer && toBusinessId && isValidObjectId(String(toBusinessId))) {
    const mapping = await BusinessContact.findOne({}).select('pairs').lean();
    const mappedId = mapping?.pairs?.[String(toBusinessId)];
    if (mappedId && isValidObjectId(String(mappedId))) {
      customer = await Customer.findOne({
        _id: mappedId,
        contactKind: 'Customer',
      }).lean();
    }
  }

  if (!customer && toBusinessId && isValidObjectId(String(toBusinessId))) {
    const toBiz = await Business.findById(toBusinessId)
      .select('name businessPrintName gstin')
      .lean();
    if (toBiz) {
      const orClauses = [];
      const gst = cleanStr(toBiz.gstin).toUpperCase();
      if (gst) {
        orClauses.push({ gstNo: { $regex: '^\\s*' + escapeRegex(gst) + '\\s*$', $options: 'i' } });
      }
      const names = [...new Set([cleanStr(toBiz.name), cleanStr(toBiz.businessPrintName)].filter(Boolean))];
      for (const n of names) {
        orClauses.push({ businessName: { $regex: '^\\s*' + escapeRegex(n) + '\\s*$', $options: 'i' } });
      }

      if (orClauses.length) {
        const candidates = await Customer.find({
          contactKind: 'Customer',
          $or: orClauses,
        }).lean();

        if (candidates.length) {
          const typeIds = [...new Set(candidates.map((c) => c.typeId).filter(Boolean).map(String))];
          const types = typeIds.length
            ? await ContactType.find({ _id: { $in: typeIds } }).select('_id name').lean()
            : [];
          const typeNameById = new Map(types.map((t) => [String(t._id), cleanStr(t.name)]));

          const score = (c) => {
            let s = 0;
            if (fromBusinessId && String(c.businessId || '') === String(fromBusinessId)) s += 100;
            if (isB2BInterstoreContactTypeName(typeNameById.get(String(c.typeId || '')))) s += 50;
            if (isProfitSharingPriceList(c.priceList)) s += 20;
            if (gst && cleanStr(c.gstNo).toUpperCase() === gst) s += 10;
            return s;
          };

          candidates.sort((a, b) => score(b) - score(a));
          customer = candidates[0];
        }
      }
    }
  }

  if (!customer) {
    return {
      customer: null,
      customerId: null,
      customerName: '',
      contactTypeName: '',
      priceList: '',
      profitSharingPercent: null,
      profitSharing: null,
      discountType: '',
      discount: null,
      isProfitSharing: false,
      validation: { enabled: false, ok: true, sharePct: null, error: '' },
    };
  }

  const ct = customer.typeId && isValidObjectId(String(customer.typeId))
    ? await ContactType.findById(customer.typeId).select('name').lean()
    : null;
  const contactTypeName = cleanStr(ct?.name);
  const customerName = customerDisplayName(customer) || 'Customer';
  const priceList = cleanStr(customer.priceList);
  const validation = validateProfitShareConfig({
    customerName,
    priceList,
    profitSharingPercent: customer.profitSharingPercent,
  });

  return {
    customer,
    customerId: String(customer._id),
    customerName,
    contactTypeName,
    priceList,
    profitSharingPercent: validation.sharePct,
    profitSharing: customer.profitSharing ?? null,
    discountType: cleanStr(customer.discountType),
    discount: customer.discount ?? null,
    isProfitSharing: validation.enabled,
    validation,
  };
}

/**
 * Extract netCost (before GST, after supplier discount) and offerPrice (after
 * selling discount, GST-inclusive) from a barcodeLabel + Item pair.
 */
export function extractBarcodePricingInputs(barcodeRow, _item = null) {
  const barcodeLabel = cleanStr(barcodeRow?.barcodeNo || barcodeRow?.barcodeGenerated || barcodeRow?.itemCode || 'Unknown');

  // Net cost: supplier-discounted net cost before GST (`finalNet` primary)
  let netCost = posNum(barcodeRow?.finalNet);
  if (netCost === null) {
    const purRate = posNum(barcodeRow?.purRate);
    if (purRate !== null) {
      const supDisc = nonNegNum(barcodeRow?.disc);
      netCost = supDisc !== null && supDisc > 0 && supDisc <= 100
        ? r2(purRate * (1 - supDisc / 100))
        : purRate;
    }
  }
  if (netCost === null) {
    netCost = posNum(barcodeRow?.hsrPurPrice);
  }

  // Offer price: customer-facing selling price after selling discount, inclusive of GST
  let offerPrice = posNum(barcodeRow?.offerPrice);
  if (offerPrice === null) {
    const retailPrice = posNum(barcodeRow?.retailPrice);
    const discPct = nonNegNum(barcodeRow?.rspOfferPct) ?? nonNegNum(barcodeRow?.disc2);
    if (retailPrice !== null && discPct !== null && discPct <= 100) {
      offerPrice = r2(retailPrice * (1 - discPct / 100));
    }
  }

  return { barcodeLabel, netCost, offerPrice };
}

/**
 * Load HSN tax slabs + Tax master rows and barcode fallback GST% for a unit.
 */
export async function resolveBarcodeSlabAndTaxes({ item = null, barcodeRow = null, businessId = null } = {}) {
  let hsn = null;
  if (item?.hsnId && isValidObjectId(String(item.hsnId))) {
    hsn = await Hsn.findById(item.hsnId).lean();
  }
  const rawHsnCode = cleanStr((hsn && hsn.code) || barcodeRow?.hsn);
  if (!hsn && rawHsnCode) {
    const rx = new RegExp('^\\s*' + escapeRegex(rawHsnCode) + '\\s*$', 'i');
    hsn = await Hsn.findOne({
      code: rx,
      ...(businessId ? { $or: [{ businessId }, { businessId: null }] } : {}),
    }).sort({ businessId: -1 }).lean();
  }

  const slabs = Array.isArray(hsn?.taxSlabs) ? hsn.taxSlabs.filter(Boolean) : [];
  const taxIds = [...new Set(slabs.map((s) => s.gstTaxNameId).filter(Boolean).map(String))];
  const taxes = taxIds.length ? await Tax.find({ _id: { $in: taxIds } }).lean() : [];
  const taxById = new Map(taxes.map((t) => [String(t._id), t]));

  const rawGst = cleanStr(barcodeRow?.gst).replace(/%/g, '').trim();
  const parsedGst = rawGst !== '' ? Number(rawGst) : null;
  const fallbackGstPct = parsedGst !== null && Number.isFinite(parsedGst) && parsedGst >= 0 ? parsedGst : null;

  return {
    hsnCode: rawHsnCode,
    slabs,
    taxById,
    fallbackGstPct,
  };
}

/**
 * Determine GST % for a given unit price using HSN price bands (when present)
 * or barcode fallback GST%.
 */
export function gstRateAtPrice(gstInfo, price) {
  if (gstInfo?.slabs?.length) {
    const picked = pickTaxSlab(gstInfo.slabs, price);
    const tax = picked?.gstTaxNameId ? gstInfo.taxById.get(String(picked.gstTaxNameId)) : null;
    if (tax) {
      const pct = slabGstPercent(tax);
      return {
        gstRate: pct,
        slabName: tax.taxName || `${pct}%`,
        tax,
      };
    }
  }
  if (gstInfo?.fallbackGstPct !== null && gstInfo?.fallbackGstPct !== undefined) {
    return {
      gstRate: gstInfo.fallbackGstPct,
      slabName: `${gstInfo.fallbackGstPct}%`,
      tax: null,
    };
  }
  return { gstRate: null, slabName: '', tax: null };
}

/**
 * Split GST into IGST vs CGST+SGST using sender & receiver business GSTINs.
 */
export function splitGstByBusinesses({ gstRate, fromBusiness, toBusiness }) {
  const rate = Number(gstRate) || 0;
  const stateOf = (g) => cleanStr(g).slice(0, 2).toUpperCase();
  const fromState = stateOf(fromBusiness?.gstin);
  const toState = stateOf(toBusiness?.gstin);
  const isInterState = Boolean(fromState && toState && fromState !== toState);

  if (isInterState) {
    return { igstPct: rate, cgstPct: 0, sgstPct: 0 };
  }
  const half = r2(rate / 2);
  return {
    igstPct: 0,
    cgstPct: half,
    sgstPct: r2(rate - half),
  };
}

/**
 * Compute full Profit Sharing calculation and DC line payload + snapshot for a
 * barcode unit. Throws ProfitSharePricingError if required inputs are missing.
 */
export async function computeProfitSharingChallanLine({
  barcodeRow,
  item = null,
  qty = 1,
  sharePct,
  fromBusiness = null,
  toBusiness = null,
  businessId = null,
  rounding = PROFIT_SHARE_RATE_ROUNDING,
}) {
  const { barcodeLabel, netCost, offerPrice } = extractBarcodePricingInputs(barcodeRow, item);

  if (netCost === null) {
    throw new ProfitSharePricingError(
      `Missing net cost (finalNet / purRate) for barcode "${barcodeLabel}".`,
      'MISSING_NET_COST',
    );
  }
  if (offerPrice === null) {
    throw new ProfitSharePricingError(
      `Missing offer price for barcode "${barcodeLabel}".`,
      'MISSING_OFFER_PRICE',
    );
  }

  const gstInfo = await resolveBarcodeSlabAndTaxes({ item, barcodeRow, businessId });
  const outputGstInfo = gstRateAtPrice(gstInfo, offerPrice);
  if (outputGstInfo.gstRate === null) {
    throw new ProfitSharePricingError(
      `Missing GST rate for barcode "${barcodeLabel}".`,
      'MISSING_GST',
    );
  }

  const firstPass = computeProfitShareRate({
    netCost,
    offerPrice,
    gstRate: outputGstInfo.gstRate,
    sharePct,
    qty,
    rounding,
  });

  // Price-dependent HSN slab check at transferRate for DC GST
  const challanGstInfo = gstRateAtPrice(gstInfo, firstPass.transferRate);
  const effectiveChallanGstRate = challanGstInfo.gstRate !== null
    ? challanGstInfo.gstRate
    : outputGstInfo.gstRate;

  const calc = effectiveChallanGstRate !== outputGstInfo.gstRate
    ? computeProfitShareRate({
      netCost,
      offerPrice,
      gstRate: outputGstInfo.gstRate,
      challanGstRate: effectiveChallanGstRate,
      sharePct,
      qty,
      rounding,
    })
    : firstPass;

  const split = splitGstByBusinesses({
    gstRate: effectiveChallanGstRate,
    fromBusiness,
    toBusiness,
  });

  const beforeTax = r2(calc.transferRate * calc.qty);
  const igstAmount = r2(beforeTax * (split.igstPct / 100));
  const cgstAmount = r2(beforeTax * (split.cgstPct / 100));
  const sgstAmount = r2(beforeTax * (split.sgstPct / 100));
  const netAmount = r2(beforeTax + igstAmount + cgstAmount + sgstAmount);
  const challanGst = r2(igstAmount + cgstAmount + sgstAmount);
  const lineProfitShare = r2(calc.profitShare * calc.qty);

  return {
    slabName: (challanGstInfo.slabName || outputGstInfo.slabName || `${effectiveChallanGstRate}%`),
    igstPct: split.igstPct,
    cgstPct: split.cgstPct,
    sgstPct: split.sgstPct,
    unitRate: calc.transferRate,
    discountPct: 0,
    discount: 0,
    roffDiscount: 0,
    finalRate: calc.transferRate,
    beforeTax,
    igstAmount,
    cgstAmount,
    sgstAmount,
    netAmount,
    /* Profit Sharing Snapshot */
    priceMode: 'PROFIT_SHARING',
    sharePct: calc.sharePct,
    netCost: calc.netCost,
    offerPrice: calc.offerPrice,
    gstRate: outputGstInfo.gstRate,
    challanGstRate: effectiveChallanGstRate,
    outputGst: calc.outputGst,
    assessableValue: calc.assessableValue,
    margin: calc.margin,
    profitShare: calc.profitShare,
    lineProfitShare,
    transferRate: calc.transferRate,
    challanGst,
    perUnitChallanGst: calc.perUnitChallanGst,
    receiverMargin: calc.receiverMargin,
    warning: calc.warning,
  };
}

/**
 * Helper to look up the Item master matching a barcode row (same rules as
 * /api/ic-delivery-challan/item-lookup).
 */
export async function findItemForBarcodeRow(barcodeRow, businessId = null) {
  if (barcodeRow?.itemId && isValidObjectId(String(barcodeRow.itemId))) {
    const byId = await Item.findById(barcodeRow.itemId).lean();
    if (byId) return byId;
  }
  const code = cleanStr(barcodeRow?.itemCode || barcodeRow?.itemName);
  if (!code) return null;
  const rx = { $regex: '^\\s*' + escapeRegex(code) + '\\s*$', $options: 'i' };
  const byCodeOrName = { $or: [{ itemCode: rx }, { name: rx }] };
  return (
    (businessId ? await Item.findOne({ ...byCodeOrName, businessId }).lean() : null)
    || await Item.findOne(byCodeOrName).lean()
    || null
  );
}

const barcodeCodeMatch = (code) => ({
  $regex: '^\\s*' + escapeRegex(cleanStr(code)) + '\\s*$',
  $options: 'i',
});

/**
 * Prepare & validate IC Delivery Challan lines on create/update.
 * - For non-Profit-Sharing customers: preserves existing lines untouched.
 * - For Profit-Sharing customers on create: validates customer config,
 *   computes transferRate & full snapshot from BarcodeLabel + Item + HSN/Tax.
 * - On edit (`existingDoc`): preserves original snapshot & percentage so
 *   changes to Customer percentage never rewrite historical DCs.
 */
export async function prepareIcChallanLines({
  doc,
  bodyItems,
  fromBusinessId,
  toBusinessId,
  customerId,
  existingDoc = null,
}) {
  const { BarcodeLabel, BARCODE_STATUS } = await import('@/lib/barcodeLabel');
  const items = Array.isArray(bodyItems) ? bodyItems : [];

  if (existingDoc) {
    if (existingDoc.priceMode === 'PROFIT_SHARING') {
      doc.customerId = existingDoc.customerId || null;
      doc.customerName = existingDoc.customerName || '';
      doc.contactTypeName = existingDoc.contactTypeName || '';
      doc.priceList = existingDoc.priceList || 'ON Profit Sharing';
      doc.profitSharingPercent = existingDoc.profitSharingPercent;
      doc.priceMode = 'PROFIT_SHARING';

      const prevByBarcode = new Map(
        (Array.isArray(existingDoc.items) ? existingDoc.items : [])
          .filter((l) => cleanStr(l?.barcodeNo))
          .map((l) => [cleanStr(l.barcodeNo).toLowerCase(), l]),
      );

      const [fromBusiness, toBusiness] = await Promise.all([
        fromBusinessId && isValidObjectId(String(fromBusinessId))
          ? Business.findById(fromBusinessId).select('gstin').lean()
          : null,
        toBusinessId && isValidObjectId(String(toBusinessId))
          ? Business.findById(toBusinessId).select('gstin').lean()
          : null,
      ]);

      const nextLines = [];
      for (const line of items) {
        const key = cleanStr(line?.barcodeNo).toLowerCase();
        const prev = prevByBarcode.get(key);
        const qty = Number(line?.qty) || 0;

        if (prev && prev.priceMode === 'PROFIT_SHARING' && Number(prev.transferRate) > 0) {
          const transferRate = Number(prev.transferRate);
          const beforeTax = r2(transferRate * qty);
          const igstPct = Number(prev.igstPct) || 0;
          const cgstPct = Number(prev.cgstPct) || 0;
          const sgstPct = Number(prev.sgstPct) || 0;
          const igstAmount = r2(beforeTax * (igstPct / 100));
          const cgstAmount = r2(beforeTax * (cgstPct / 100));
          const sgstAmount = r2(beforeTax * (sgstPct / 100));
          const challanGst = r2(igstAmount + cgstAmount + sgstAmount);
          const netAmount = r2(beforeTax + challanGst);
          const lineProfitShare = r2((Number(prev.profitShare) || 0) * qty);

          nextLines.push({
            ...prev,
            ...line,
            qty,
            unitRate: transferRate,
            discountPct: 0,
            discount: 0,
            roffDiscount: 0,
            finalRate: transferRate,
            beforeTax,
            igstPct,
            cgstPct,
            sgstPct,
            igstAmount,
            cgstAmount,
            sgstAmount,
            netAmount,
            priceMode: 'PROFIT_SHARING',
            sharePct: prev.sharePct,
            netCost: prev.netCost,
            offerPrice: prev.offerPrice,
            gstRate: prev.gstRate,
            challanGstRate: prev.challanGstRate ?? prev.gstRate,
            outputGst: prev.outputGst,
            assessableValue: prev.assessableValue,
            margin: prev.margin,
            profitShare: prev.profitShare,
            lineProfitShare,
            transferRate,
            challanGst,
            perUnitChallanGst: prev.perUnitChallanGst,
            receiverMargin: prev.receiverMargin,
            warning: prev.warning || '',
          });
          continue;
        }

        const barcodeRow = key
          ? await BarcodeLabel.findOne({
            $or: [{ barcodeNo: barcodeCodeMatch(line.barcodeNo) }, { barcodeGenerated: barcodeCodeMatch(line.barcodeNo) }],
            ...(fromBusinessId ? { $or: [{ businessId: String(fromBusinessId) }, { businessId: '' }, { businessId: { $exists: false } }] } : {}),
          }).lean()
          : null;
        if (!barcodeRow) {
          throw new ProfitSharePricingError(
            `Barcode "${line?.barcodeNo || ''}" was not found for Profit Sharing pricing.`,
            'BARCODE_NOT_FOUND',
          );
        }
        const item = await findItemForBarcodeRow(barcodeRow, fromBusinessId);
        const ps = await computeProfitSharingChallanLine({
          barcodeRow,
          item,
          qty,
          sharePct: existingDoc.profitSharingPercent,
          fromBusiness,
          toBusiness,
          businessId: fromBusinessId,
        });
        nextLines.push({ ...line, ...ps });
      }
      return nextLines;
    }

    return items;
  }

  // Create path
  const resolved = await resolveReceivingCustomer({
    fromBusinessId,
    toBusinessId,
    customerId,
  });

  doc.customerId = resolved.customerId || null;
  doc.customerName = resolved.customerName || '';
  doc.contactTypeName = resolved.contactTypeName || '';
  doc.priceList = resolved.priceList || '';
  doc.profitSharingPercent = resolved.isProfitSharing ? resolved.validation.sharePct : null;
  doc.priceMode = resolved.isProfitSharing ? 'PROFIT_SHARING' : '';

  if (!resolved.isProfitSharing) {
    return items;
  }

  if (!resolved.validation.ok) {
    throw new ProfitSharePricingError(resolved.validation.error, 'INVALID_CUSTOMER_CONFIG');
  }

  const [fromBusiness, toBusiness] = await Promise.all([
    fromBusinessId && isValidObjectId(String(fromBusinessId))
      ? Business.findById(fromBusinessId).select('gstin').lean()
      : null,
    toBusinessId && isValidObjectId(String(toBusinessId))
      ? Business.findById(toBusinessId).select('gstin').lean()
      : null,
  ]);

  const bizScope = fromBusinessId
    ? {
      $or: [
        { businessId: String(fromBusinessId) },
        { businessId: '' },
        { businessId: { $exists: false } },
      ],
    }
    : {};

  const computedLines = [];
  for (const line of items) {
    const code = cleanStr(line?.barcodeNo);
    if (!code) {
      throw new ProfitSharePricingError('Every challan line must specify a barcode number.', 'MISSING_BARCODE');
    }
    const rx = barcodeCodeMatch(code);
    const barcodeRow = await BarcodeLabel.findOne({
      $and: [
        { $or: [{ barcodeNo: rx }, { barcodeGenerated: rx }] },
        { status: BARCODE_STATUS.IN_STOCK },
        bizScope,
      ],
    }).lean();

    if (!barcodeRow) {
      throw new ProfitSharePricingError(
        `No in-stock barcode "${code}" was found at this branch.`,
        'BARCODE_NOT_FOUND',
      );
    }

    const item = await findItemForBarcodeRow(barcodeRow, fromBusinessId);
    const ps = await computeProfitSharingChallanLine({
      barcodeRow,
      item,
      qty: Number(line?.qty) || 0,
      sharePct: resolved.validation.sharePct,
      fromBusiness,
      toBusiness,
      businessId: fromBusinessId,
    });

    computedLines.push({
      ...line,
      barcodeNo: line.barcodeNo || barcodeRow.barcodeNo || barcodeRow.barcodeGenerated || '',
      itemId: line.itemId || (item ? String(item._id) : ''),
      itemCode: line.itemCode || item?.itemCode || barcodeRow.itemCode || '',
      itemName: line.itemName || item?.name || barcodeRow.printDescription || barcodeRow.supplierDescription || '',
      hsn: line.hsn || barcodeRow.hsn || '',
      uom: line.uom || barcodeRow.uom || barcodeRow.uomType || '',
      ...ps,
    });
  }

  return computedLines;
}


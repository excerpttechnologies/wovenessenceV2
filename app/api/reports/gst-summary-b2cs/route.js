// // import { isValidObjectId } from 'mongoose';
// // import dbConnect from '@/lib/db';
// // import { requireSession } from '@/lib/session';
// // import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
// // import PosInvoice from '@/models/PosInvoice';
// // import CompanyLocation from '@/models/CompanyLocation';
// // import { Customer } from '@/lib/contacts';
// // import { stateFromGstin, stateCodeFromGstin } from '@/lib/gstLookup';
// // import {
// //     json, num, r2, requireReportScope, scopeFilter, dateRange, linesOf, lineNet,
// // } from '@/lib/reports';

// // /* /api/reports/gst-summary-b2cs - read-only. Feeds the B2CS tab of
// //    /admin/reports/gst-summary (GSTR-1 "b2cs" sheet: Summary For B2CS(7)).

// //    B2C small (user, 10-12-2026): every POS bill that is not B2B and not B2CL -
// //      - walk-in bills (no customer), and
// //      - Un-Registered customer bills of 50,000 or less (above 50,000 they go
// //        to the B2CL tab).
// //    Registered customers (B2B tab) are left out.

// //    Rows are grouped by Place Of Supply + GST rate, Type "OE" (not
// //    e-commerce). RSP is GST-inclusive, so taxable = amount / (1 + rate/100),
// //    as on the till; return lines count negative. Place Of Supply: the
// //    customer's billing state, else the selling location's state / GSTIN.
// //    Applicable % of Tax Rate, Cess Amount and E-Commerce GSTIN are blank. */

// // const B2CL_MIN_BILL = 50000;

// // const typeKey = (contact) =>
// //     String(contact?.businessType || '').trim().toLowerCase().replace(/[^a-z]/g, '');

// // /* state name -> "code-NAME", built from the GSTIN state list */
// // const CODES = [...Array.from({ length: 38 }, (_, i) => String(i + 1).padStart(2, '0')), '97'];
// // const CODE_BY_STATE = new Map();
// // CODES.forEach((code) => {
// //     const name = stateFromGstin(code);
// //     if (name && !CODE_BY_STATE.has(name)) CODE_BY_STATE.set(name, code);
// // });

// // function placeFromState(state) {
// //     const name = String(state || '').trim().toUpperCase().replace(/\s*&\s*/g, ' AND ').replace(/\s+/g, ' ');
// //     if (!name) return '';
// //     const code = CODE_BY_STATE.get(name);
// //     return code ? `${code}-${name}` : name;
// // }

// // function placeFromGstin(gstin) {
// //     const code = stateCodeFromGstin(gstin);
// //     return code ? `${code}-${stateFromGstin(gstin)}` : '';
// // }

// // export async function GET(req) {
// //     const session = await requireSession();
// //     if (!session) return json({ error: 'Unauthorized' }, 401);

// //     const sp = new URL(req.url).searchParams;
// //     await dbConnect();
// //     const scope = await requireReportScope(session, sp);
// //     if (!scope.ok) return scope.response;
// //     if (!scope.businessId) return json({ error: 'Select a business to run the GST report.' }, 422);
// //     if (!sp.get('fromDate') || !sp.get('toDate')) {
// //         return json({ error: 'Date From and Date To are required.' }, 422);
// //     }
// //     if (Number.isNaN(new Date(sp.get('fromDate')).getTime()) || Number.isNaN(new Date(sp.get('toDate')).getTime())) {
// //         return json({ error: 'Enter valid report dates.' }, 422);
// //     }

// //     const denied = await screenDenialAny({
// //         session,
// //         screens: [SCREENS.GST_SUMMARY, SCREENS.GST_REPORT],
// //         action: PERM.READ,
// //         businessId: scope.businessId,
// //         label: 'the GST summary',
// //     });
// //     if (denied) return json({ error: denied.message, code: denied.code }, 403);

// //     const bills = await PosInvoice.find({ ...scopeFilter(scope), ...dateRange(sp, 'date') })
// //         .select('locationId customerId customerSnapshot totalAmount shippingDetails items').limit(10000).lean();

// //     const customerIds = [...new Set(bills.map((b) => String(b.customerId || '')).filter(isValidObjectId))];
// //     const locationIds = [...new Set(bills.map((b) => String(b.locationId || '')).filter(isValidObjectId))];
// //     const [customers, locations] = await Promise.all([
// //         customerIds.length
// //             ? Customer.find({ _id: { $in: customerIds } }).select('_id businessType billingState').lean()
// //             : [],
// //         locationIds.length
// //             ? CompanyLocation.find({ _id: { $in: locationIds } }).select('_id state gstin').lean()
// //             : [],
// //     ]);
// //     const customerById = new Map(customers.map((c) => [String(c._id), c]));
// //     const locationById = new Map(locations.map((l) => [String(l._id), l]));

// //     const groups = new Map();
// //     let billCount = 0;
// //     bills.forEach((bill) => {
// //         const contact = bill.customerId
// //             ? customerById.get(String(bill.customerId)) || bill.customerSnapshot || null
// //             : null;
// //         const kind = typeKey(contact);
// //         if (kind === 'registered') return; /* B2B tab */
// //         if (kind === 'unregistered' && num(bill.totalAmount) > B2CL_MIN_BILL) return; /* B2CL tab */

// //         const loc = locationById.get(String(bill.locationId || ''));
// //         const placeOfSupply = placeFromState(contact?.billingState || bill.customerSnapshot?.billingState)
// //             || placeFromState(loc?.state) || placeFromGstin(loc?.gstin);

// //         billCount += 1;
// //         linesOf(bill).forEach((line) => {
// //             const rate = num(line.gst);
// //             const key = `${placeOfSupply}|${rate}`;
// //             if (!groups.has(key)) groups.set(key, { placeOfSupply, rate, taxable: 0 });
// //             groups.get(key).taxable += lineNet(line) / (1 + rate / 100);
// //         });
// //         const sd = bill.shippingDetails;
// //         if (sd?.enabled && Number(sd.totalAmount || 0) > 0) {
// //             const rate = num(sd.gstRate);
// //             const key = `${placeOfSupply}|${rate}`;
// //             if (!groups.has(key)) groups.set(key, { placeOfSupply, rate, taxable: 0 });
// //             groups.get(key).taxable += Number.isFinite(Number(sd.taxableAmount))
// //                 ? num(sd.taxableAmount)
// //                 : num(sd.totalAmount) / (1 + rate / 100);
// //         }
// //     });

// //     const rows = [...groups.values()].map((g) => ({
// //         _id: `${g.placeOfSupply}|${g.rate}`,
// //         type: 'OE',
// //         placeOfSupply: g.placeOfSupply,
// //         applicablePct: '',
// //         rate: r2(g.rate),
// //         taxableValue: r2(g.taxable),
// //         cessAmount: '',
// //         ecommerceGstin: '',
// //     })).sort((a, b) => a.placeOfSupply.localeCompare(b.placeOfSupply, undefined, { numeric: true })
// //         || a.rate - b.rate);

// //     return json({
// //         rows,
// //         totals: {
// //             bills: billCount,
// //             taxableValue: r2(rows.reduce((s, r) => s + r.taxableValue, 0)),
// //         },
// //     });
// // }





// import { isValidObjectId } from 'mongoose';
// import dbConnect from '@/lib/db';
// import { requireSession } from '@/lib/session';
// import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
// import PosInvoice from '@/models/PosInvoice';
// import CompanyLocation from '@/models/CompanyLocation';
// import { Customer } from '@/lib/contacts';
// import { stateFromGstin, stateCodeFromGstin } from '@/lib/gstLookup';
// import {
//     json, num, r2, requireReportScope, scopeFilter, dateRange, linesOf, lineNet,
// } from '@/lib/reports';

// /* /api/reports/gst-summary-b2cs - read-only. Feeds the B2CS tab of
//    /admin/reports/gst-summary (GSTR-1 "b2cs" sheet: Summary For B2CS(7)).

//    B2C small - GST portal rule (user, 11-12-2026; replaces the earlier
//    "50,000 or less" rule of 10-12-2026): walk-in bills (no customer) and
//    Un-Registered customer bills that are
//      - intra-state (customer's billing state = selling location's state,
//        or no billing state): any value
//      - inter-state: invoice value 1,00,000 or less for bills from 1 Aug 2024,
//        2,50,000 or less for bills up to 31 Jul 2024.
//    Registered customers (B2B tab) are left out.

//    Rows are grouped by Place Of Supply + GST rate, Type "OE" (not
//    e-commerce). RSP is GST-inclusive, so taxable = amount / (1 + rate/100),
//    as on the till; return lines count negative. Place Of Supply: the
//    customer's billing state, else the selling location's state / GSTIN.
//    Applicable % of Tax Rate, Cess Amount and E-Commerce GSTIN are blank. */

// const INTER_MAX = 100000;          /* from the August 2024 return period */
// const INTER_MAX_OLD = 250000;      /* up to the July 2024 return period */
// const NEW_LIMIT_FROM = new Date('2024-08-01T00:00:00');

// const typeKey = (contact) =>
//     String(contact?.businessType || '').trim().toLowerCase().replace(/[^a-z]/g, '');

// /* state name -> "code-NAME", built from the GSTIN state list */
// const CODES = [...Array.from({ length: 38 }, (_, i) => String(i + 1).padStart(2, '0')), '97'];
// const CODE_BY_STATE = new Map();
// CODES.forEach((code) => {
//     const name = stateFromGstin(code);
//     if (name && !CODE_BY_STATE.has(name)) CODE_BY_STATE.set(name, code);
// });

// function placeFromState(state) {
//     const name = String(state || '').trim().toUpperCase().replace(/\s*&\s*/g, ' AND ').replace(/\s+/g, ' ');
//     if (!name) return '';
//     const code = CODE_BY_STATE.get(name);
//     return code ? `${code}-${name}` : name;
// }

// function placeFromGstin(gstin) {
//     const code = stateCodeFromGstin(gstin);
//     return code ? `${code}-${stateFromGstin(gstin)}` : '';
// }

// /* "29-KARNATAKA" / "KARNATAKA" -> "29" */
// function stateCodeOf(place) {
//     const m = String(place || '').match(/^(\d{2})-/);
//     if (m) return m[1];
//     return CODE_BY_STATE.get(String(place || '').trim().toUpperCase()) || '';
// }

// export async function GET(req) {
//     const session = await requireSession();
//     if (!session) return json({ error: 'Unauthorized' }, 401);

//     const sp = new URL(req.url).searchParams;
//     await dbConnect();
//     const scope = await requireReportScope(session, sp);
//     if (!scope.ok) return scope.response;
//     if (!scope.businessId) return json({ error: 'Select a business to run the GST report.' }, 422);
//     if (!sp.get('fromDate') || !sp.get('toDate')) {
//         return json({ error: 'Date From and Date To are required.' }, 422);
//     }
//     if (Number.isNaN(new Date(sp.get('fromDate')).getTime()) || Number.isNaN(new Date(sp.get('toDate')).getTime())) {
//         return json({ error: 'Enter valid report dates.' }, 422);
//     }

//     const denied = await screenDenialAny({
//         session,
//         screens: [SCREENS.GST_SUMMARY, SCREENS.GST_REPORT],
//         action: PERM.READ,
//         businessId: scope.businessId,
//         label: 'the GST summary',
//     });
//     if (denied) return json({ error: denied.message, code: denied.code }, 403);

//     const bills = await PosInvoice.find({ ...scopeFilter(scope), ...dateRange(sp, 'date') })
//         .select('date locationId customerId customerSnapshot totalAmount shippingDetails items').limit(10000).lean();

//     const customerIds = [...new Set(bills.map((b) => String(b.customerId || '')).filter(isValidObjectId))];
//     const locationIds = [...new Set(bills.map((b) => String(b.locationId || '')).filter(isValidObjectId))];
//     const [customers, locations] = await Promise.all([
//         customerIds.length
//             ? Customer.find({ _id: { $in: customerIds } }).select('_id businessType billingState').lean()
//             : [],
//         locationIds.length
//             ? CompanyLocation.find({ _id: { $in: locationIds } }).select('_id state gstin').lean()
//             : [],
//     ]);
//     const customerById = new Map(customers.map((c) => [String(c._id), c]));
//     const locationById = new Map(locations.map((l) => [String(l._id), l]));

//     const groups = new Map();
//     let billCount = 0;
//     bills.forEach((bill) => {
//         const contact = bill.customerId
//             ? customerById.get(String(bill.customerId)) || bill.customerSnapshot || null
//             : null;
//         const kind = typeKey(contact);
//         if (kind === 'registered') return; /* B2B tab */

//         const loc = locationById.get(String(bill.locationId || ''));
//         const sellerPlace = placeFromState(loc?.state) || placeFromGstin(loc?.gstin);
//         const placeOfSupply = placeFromState(contact?.billingState || bill.customerSnapshot?.billingState)
//             || sellerPlace;

//         /* inter-state bills above the limit are B2C Large, not B2CS */
//         const buyerCode = stateCodeOf(placeOfSupply);
//         const sellerCode = stateCodeFromGstin(loc?.gstin) || stateCodeOf(sellerPlace);
//         if (buyerCode && sellerCode && buyerCode !== sellerCode) {
//             const max = bill.date && new Date(bill.date) < NEW_LIMIT_FROM ? INTER_MAX_OLD : INTER_MAX;
//             if (num(bill.totalAmount) > max) return;
//         }

//         billCount += 1;
//         linesOf(bill).forEach((line) => {
//             const rate = num(line.gst);
//             const key = `${placeOfSupply}|${rate}`;
//             if (!groups.has(key)) groups.set(key, { placeOfSupply, rate, taxable: 0 });
//             groups.get(key).taxable += lineNet(line) / (1 + rate / 100);
//         });
//         const sd = bill.shippingDetails;
//         if (sd?.enabled && Number(sd.totalAmount || 0) > 0) {
//             const rate = num(sd.gstRate);
//             const key = `${placeOfSupply}|${rate}`;
//             if (!groups.has(key)) groups.set(key, { placeOfSupply, rate, taxable: 0 });
//             groups.get(key).taxable += Number.isFinite(Number(sd.taxableAmount))
//                 ? num(sd.taxableAmount)
//                 : num(sd.totalAmount) / (1 + rate / 100);
//         }
//     });

//     const rows = [...groups.values()].map((g) => ({
//         _id: `${g.placeOfSupply}|${g.rate}`,
//         type: 'OE',
//         placeOfSupply: g.placeOfSupply,
//         applicablePct: '',
//         rate: r2(g.rate),
//         taxableValue: r2(g.taxable),
//         cessAmount: '',
//         ecommerceGstin: '',
//     })).sort((a, b) => a.placeOfSupply.localeCompare(b.placeOfSupply, undefined, { numeric: true })
//         || a.rate - b.rate);

//     return json({
//         rows,
//         totals: {
//             bills: billCount,
//             taxableValue: r2(rows.reduce((s, r) => s + r.taxableValue, 0)),
//         },
//     });
// }
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import PosInvoice from '@/models/PosInvoice';
import CompanyLocation from '@/models/CompanyLocation';
import { Customer } from '@/lib/contacts';
import { stateFromGstin, stateCodeFromGstin } from '@/lib/gstLookup';
import {
    json, num, r2, requireReportScope, scopeFilter, dateRange, linesOf, lineNet,
} from '@/lib/reports';

/* /api/reports/gst-summary-b2cs - read-only. Feeds the B2CS tab of
   /admin/reports/gst-summary (GSTR-1 "b2cs" sheet: Summary For B2CS(7)).

   B2C small - GST portal rule (user, 11-12-2026; replaces the earlier
   "50,000 or less" rule of 10-12-2026): walk-in bills (no customer) and
   Un-Registered customer bills that are
     - intra-state (customer's billing state = selling location's state,
       or no billing state): any value
     - inter-state: invoice value 1,00,000 or less for bills from 1 Aug 2024,
       2,50,000 or less for bills up to 31 Jul 2024.
   Registered customers (B2B tab) are left out.

   Rows are grouped by Place Of Supply + GST rate, Type "OE" (not
   e-commerce). RSP is GST-inclusive, so taxable = amount / (1 + rate/100),
   as on the till; return lines count negative. Place Of Supply: the
   customer's billing state, else the selling location's state / GSTIN.
   Applicable % of Tax Rate, Cess Amount and E-Commerce GSTIN are blank. */

const INTER_MAX = 100000;          /* from the August 2024 return period */
const INTER_MAX_OLD = 250000;      /* up to the July 2024 return period */
const NEW_LIMIT_FROM = new Date('2024-08-01T00:00:00');

const typeKey = (contact) =>
    String(contact?.businessType || '').trim().toLowerCase().replace(/[^a-z]/g, '');

/* state name -> "code-NAME", built from the GSTIN state list */
const CODES = [...Array.from({ length: 38 }, (_, i) => String(i + 1).padStart(2, '0')), '97'];
const CODE_BY_STATE = new Map();
CODES.forEach((code) => {
    const name = stateFromGstin(code);
    if (name && !CODE_BY_STATE.has(name)) CODE_BY_STATE.set(name, code);
});

function placeFromState(state) {
    const name = String(state || '').trim().toUpperCase().replace(/\s*&\s*/g, ' AND ').replace(/\s+/g, ' ');
    if (!name) return '';
    const code = CODE_BY_STATE.get(name);
    return code ? `${code}-${name}` : name;
}

function placeFromGstin(gstin) {
    const code = stateCodeFromGstin(gstin);
    return code ? `${code}-${stateFromGstin(gstin)}` : '';
}

/* "29-KARNATAKA" / "KARNATAKA" -> "29" */
function stateCodeOf(place) {
    const m = String(place || '').match(/^(\d{2})-/);
    if (m) return m[1];
    return CODE_BY_STATE.get(String(place || '').trim().toUpperCase()) || '';
}

export async function GET(req) {
    const session = await requireSession();
    if (!session) return json({ error: 'Unauthorized' }, 401);

    const sp = new URL(req.url).searchParams;
    await dbConnect();
    const scope = await requireReportScope(session, sp);
    if (!scope.ok) return scope.response;
    if (!scope.businessId) return json({ error: 'Select a business to run the GST report.' }, 422);
    if (!sp.get('fromDate') || !sp.get('toDate')) {
        return json({ error: 'Date From and Date To are required.' }, 422);
    }
    if (Number.isNaN(new Date(sp.get('fromDate')).getTime()) || Number.isNaN(new Date(sp.get('toDate')).getTime())) {
        return json({ error: 'Enter valid report dates.' }, 422);
    }

    const denied = await screenDenialAny({
        session,
        screens: [SCREENS.GST_SUMMARY, SCREENS.GST_REPORT],
        action: PERM.READ,
        businessId: scope.businessId,
        label: 'the GST summary',
    });
    if (denied) return json({ error: denied.message, code: denied.code }, 403);

    const bills = await PosInvoice.find({ ...scopeFilter(scope), ...dateRange(sp, 'date') })
        .select('date locationId customerId customerSnapshot totalAmount shippingDetails items').limit(10000).lean();

    const customerIds = [...new Set(bills.map((b) => String(b.customerId || '')).filter(isValidObjectId))];
    const locationIds = [...new Set(bills.map((b) => String(b.locationId || '')).filter(isValidObjectId))];
    const [customers, locations] = await Promise.all([
        customerIds.length
            ? Customer.find({ _id: { $in: customerIds } }).select('_id businessType billingState').lean()
            : [],
        locationIds.length
            ? CompanyLocation.find({ _id: { $in: locationIds } }).select('_id state gstin').lean()
            : [],
    ]);
    const customerById = new Map(customers.map((c) => [String(c._id), c]));
    const locationById = new Map(locations.map((l) => [String(l._id), l]));

    const groups = new Map();
    let billCount = 0;
    bills.forEach((bill) => {
        const contact = bill.customerId
            ? customerById.get(String(bill.customerId)) || bill.customerSnapshot || null
            : null;
        const kind = typeKey(contact);
        if (kind === 'registered') return; /* B2B tab */

        const loc = locationById.get(String(bill.locationId || ''));
        const sellerPlace = placeFromState(loc?.state) || placeFromGstin(loc?.gstin);
        const placeOfSupply = placeFromState(contact?.billingState || bill.customerSnapshot?.billingState)
            || sellerPlace;

        /* inter-state bills above the limit are B2C Large, not B2CS */
        const buyerCode = stateCodeOf(placeOfSupply);
        const sellerCode = stateCodeFromGstin(loc?.gstin) || stateCodeOf(sellerPlace);
        if (buyerCode && sellerCode && buyerCode !== sellerCode) {
            const max = bill.date && new Date(bill.date) < NEW_LIMIT_FROM ? INTER_MAX_OLD : INTER_MAX;
            if (num(bill.totalAmount) > max) return;
        }

        billCount += 1;
        linesOf(bill).forEach((line) => {
            const rate = num(line.gst);
            const key = `${placeOfSupply}|${rate}`;
            if (!groups.has(key)) groups.set(key, { placeOfSupply, rate, taxable: 0 });
            groups.get(key).taxable += lineNet(line) / (1 + rate / 100);
        });
        const sd = bill.shippingDetails;
        if (sd?.enabled && Number(sd.totalAmount || 0) > 0) {
            const rate = num(sd.gstRate);
            const key = `${placeOfSupply}|${rate}`;
            if (!groups.has(key)) groups.set(key, { placeOfSupply, rate, taxable: 0 });
            groups.get(key).taxable += Number.isFinite(Number(sd.taxableAmount))
                ? num(sd.taxableAmount)
                : num(sd.totalAmount) / (1 + rate / 100);
        }
    });

    const rows = [...groups.values()].map((g) => ({
        _id: `${g.placeOfSupply}|${g.rate}`,
        type: 'OE',
        placeOfSupply: g.placeOfSupply,
        applicablePct: '',
        rate: r2(g.rate),
        taxableValue: r2(g.taxable),
        cessAmount: '',
        ecommerceGstin: '',
    })).sort((a, b) => a.placeOfSupply.localeCompare(b.placeOfSupply, undefined, { numeric: true })
        || a.rate - b.rate);

    return json({
        rows,
        totals: {
            bills: billCount,
            taxableValue: r2(rows.reduce((s, r) => s + r.taxableValue, 0)),
        },
    });
}

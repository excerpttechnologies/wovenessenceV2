// // // // 'use client';

// // // // import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
// // // // import { useRouter, useSearchParams } from 'next/navigation';
// // // // import Icon from '@/components/Icon';
// // // // import Field from '@/components/Field';
// // // // import MultiSelect from '@/components/MultiSelect';
// // // // import ProductImage from '@/components/ProductImage';
// // // // import { useScanner, useBarcodeLookup, useScanSound } from '@/components/useScanner';
// // // // import { useOptions } from '@/components/useOptions';
// // // // import { useScope } from '@/components/ScopeContext';
// // // // import MultiplePayDialog from '@/components/MultiplePayDialog';
// // // // import PosInvoiceReturnModal from '@/components/PosInvoiceReturnModal';
// // // // import SupplierImportPanel from '@/components/SupplierImportPanel';
// // // // import { uomTypeOf, posQtyConfig, stepPosQty, fallbackPosQty, roundStepQty } from '@/lib/barcodeUnits';
// // // // import { round2, roundRupee } from '@/lib/posRounding';

// // // // const PAYMENT_MODES = ['Cash', 'Credit', 'Export', 'COD'];
// // // // /* Kept in step with the same list in components/MultiplePayDialog.jsx,
// // // //    which is the one the dialog actually renders. */
// // // // const MULTI_PAYMENT_METHODS = ['Cash', 'UPI/Card', 'Bank Deposit'];
// // // // const CUSTOMER_DEFAULTS = {
// // // //   typeId: '', businessType: 'Un-Registered', gstNo: '', businessName: '', shortName: '',
// // // //   prefix: 'Mrs.', firstName: '', middleName: '', lastName: '', dob: '', gender: 'Female',
// // // //   billingAddressLine1: '', billingAddressLine2: '',
// // // //   /* the counter is in Bangalore, so that is the city nearly every walk-in customer gets.
// // // //      Stored exactly as /api/cities returns it - the picker's value IS the city name,
// // // //      and the list also holds 'Bangalore Urban' and 'Bangalore Rural', so the spelling has
// // // //      to match the plain one or the box would open blank. State and Country stay empty,
// // // //      exactly as they do when the city is picked by hand: only the Zip box fills those. */
// // // //   billingCity: 'Bangalore', billingState: '',
// // // //   billingCountry: '', billingDistrict: '', billingTaluk: '', billingZipCode: '',
// // // //   billingMobile: '', billingAlternateContactNumber: '', billingLandline: '', billingFax: '',
// // // //   billingEmail: '', billingEmail2: '', billingWebsiteUrl: '',
// // // //   additionalDetails: '',
// // // // };
// // // // /* A title that states the customer's gender fills the Gender box for the
// // // //    operator. Only the three that actually carry one are mapped: Dr., Prof.,
// // // //    CA, Sr., Fr. and M/s. say nothing about gender (M/s. is a firm), so
// // // //    choosing one of those leaves whatever the operator has already picked. */
// // // // const GENDER_FOR_PREFIX = { 'Mr.': 'Male', 'Mrs.': 'Female', 'Ms.': 'Female' };

// // // // /* The counter sells to walk-in shoppers far more often than to another
// // // //    branch, so the Type box opens on Retail rather than on whichever type
// // // //    happens to have been created first. Matched on the label because the ids
// // // //    are per business; falls back to the old behaviour when no type is named
// // // //    Retail. */
// // // // const retailFirst = (types) => (
// // // //   /* the stored "RETAIL" customer type displays as "E-COMM" (see
// // // //      lib/contactTypeLabels.js) - match either spelling so the Type box still
// // // //      opens on it */
// // // //   (types.find((t) => /^\s*(retail|e-comm)\s*$/i.test(String(t.label || ''))) || types[0] || {}).value || ''
// // // // );

// // // // const money = (value) => {
// // // //   const n = round2(value);
// // // //   return Number.isInteger(n) ? String(n) : n.toFixed(2);
// // // // };
// // // // /* GST is a PERCENTAGE, not money, so it keeps a real fraction (2.5) and
// // // //    loses only a pointless one (5, not 5.00) */
// // // // const gstPct = (value) => String(Math.round(Number(value || 0) * 100) / 100);
// // // // /* PCS or MTR for a bill line: its own uomType when the scan stored one,
// // // //    otherwise read off the free-text UOM by uomTypeOf() */
// // // // const unitLabel = (row) => {
// // // //   const stored = String(row.uomType || '').trim().toUpperCase();
// // // //   const kind = stored === 'PC' || stored === 'MTR' ? stored : uomTypeOf(row.uom);
// // // //   return kind === 'MTR' ? 'MTR' : 'PCS';
// // // // };
// // // // const customerLabel = (customer) => {
// // // //   const business = String(customer.businessName || '').trim();
// // // //   const person = [customer.firstName, customer.middleName, customer.lastName]
// // // //     .filter(Boolean).join(' ').trim();
// // // //   /* A REGISTERED customer is saved with its business name in both places -
// // // //      the master requires a first name and that dialog shows no Name box, so
// // // //      the business name stands in for it. Joining the two blindly printed
// // // //      "LABH FASHIONS LABH FASHIONS". Compared case-insensitively because the
// // // //      app upper-cases what it displays but stores what was typed. */
// // // //   const repeat = business && person.toLowerCase() === business.toLowerCase();
// // // //   const name = [business, repeat ? '' : person].filter(Boolean).join(' ').trim();
// // // //   return [name || 'Unnamed Customer', customer.billingMobile].filter(Boolean).join(' - ');
// // // // };

// // // // /* The read-only CustomerInfoPanel that used to live here has been replaced by
// // // //    components/CustomerProfilePanel.jsx, which shows the same master fields on
// // // //    its Details tab and adds the purchase and return history the counter
// // // //    actually asks for. */

// // // // /* Till calculator - the keypad popover the deployed POS has in its top bar.

// // // //    Deliberately NOT eval(). The display is operator-typed text, and eval would
// // // //    execute whatever ends up in it; this walks the tokens instead, so the worst a
// // // //    malformed entry can do is show "Error". Two passes give * and / precedence
// // // //    over + and -, which a plain left-to-right fold would get wrong (2+3*4=14,
// // // //    not 20). */
// // // // function calcEvaluate(expr) {
// // // //   const tokens = String(expr).match(/(\d+\.?\d*|[+\-*/])/g);
// // // //   if (!tokens || !tokens.length) return '';

// // // //   const pass1 = [];
// // // //   for (let i = 0; i < tokens.length; i += 1) {
// // // //     const t = tokens[i];
// // // //     if (t === '*' || t === '/') {
// // // //       const left = Number(pass1.pop());
// // // //       const right = Number(tokens[i + 1]);
// // // //       i += 1;
// // // //       pass1.push(t === '*' ? left * right : right === 0 ? NaN : left / right);
// // // //     } else {
// // // //       pass1.push(t);
// // // //     }
// // // //   }

// // // //   let acc = Number(pass1[0]);
// // // //   for (let i = 1; i < pass1.length; i += 2) {
// // // //     const n = Number(pass1[i + 1]);
// // // //     acc = pass1[i] === '+' ? acc + n : acc - n;
// // // //   }
// // // //   if (!Number.isFinite(acc)) return 'Error';
// // // //   return String(Math.round(acc * 1e6) / 1e6);
// // // // }

// // // // const CALC_KEYS = [
// // // //   ['C', '%', 'back', '/'],
// // // //   ['7', '8', '9', '*'],
// // // //   ['4', '5', '6', '-'],
// // // //   ['1', '2', '3', '+'],
// // // //   ['0', '.', '='],
// // // // ];

// // // // function Calculator({ onClose }) {
// // // //   const [expr, setExpr] = useState('');

// // // //   function press(key) {
// // // //     if (key === 'C') { setExpr(''); return; }
// // // //     if (key === 'back') { setExpr((e) => e.slice(0, -1)); return; }
// // // //     if (key === '=') { setExpr((e) => calcEvaluate(e)); return; }
// // // //     /* % reads as "of a hundred" on a till - 12% becomes 0.12 - rather than as
// // // //        a remainder operator, which is what a cashier reaching for it means. */
// // // //     if (key === '%') { setExpr((e) => (e ? String(Number(calcEvaluate(e)) / 100) : e)); return; }
// // // //     setExpr((e) => e + key);
// // // //   }

// // // //   const keyClass = (key) => {
// // // //     if (key === 'C') return 'bg-danger text-white';
// // // //     if (key === '=') return 'col-span-2 bg-okgreen text-white';
// // // //     if (['/', '*', '-', '+', '%', 'back'].includes(key)) return 'bg-[#6b7280] text-white';
// // // //     return 'bg-pillgrey text-ink';
// // // //   };

// // // //   return (
// // // //     <div className="absolute left-0 top-full z-[70] mt-1 w-64 rounded-lg border border-line bg-white p-3 shadow-pop" onClick={(e) => e.stopPropagation()}>
// // // //       <div className="mb-2 flex items-center justify-between">
// // // //         <span className="text-[13px] font-semibold">Calculator</span>
// // // //         <button type="button" aria-label="Close" onClick={onClose}><Icon name="x" size={14} /></button>
// // // //       </div>
// // // //       <input
// // // //         className="f-input mb-2 text-right text-[15px]"
// // // //         value={expr}
// // // //         onChange={(e) => setExpr(e.target.value.replace(/[^0-9.+\-*/]/g, ''))}
// // // //         onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); press('='); } }}
// // // //       />
// // // //       <div className="grid grid-cols-4 gap-1.5">
// // // //         {CALC_KEYS.flat().map((key) => (
// // // //           <button
// // // //             key={key}
// // // //             type="button"
// // // //             className={'h-9 rounded text-[14px] font-semibold ' + keyClass(key)}
// // // //             onClick={() => press(key)}
// // // //           >
// // // //             {key === 'back' ? '⌫' : key}
// // // //           </button>
// // // //         ))}
// // // //       </div>
// // // //     </div>
// // // //   );
// // // // }

// // // // /* The rest of the billing block, in the order the Customers page shows it.
// // // //    City, Zip and Mobile are rendered separately above because they are not
// // // //    plain text boxes - City is the searchable picker and Zip auto-fills the
// // // //    address fields. */
// // // // /* State, Country, District, Taluk and Fax are deliberately NOT here: the
// // // //    counter does not type them, so the boxes only lengthened the dialog. Nor is
// // // //    Landline, for the same reason.

// // // //    They are hidden, not removed. Each one stays in CUSTOMER_DEFAULTS and is
// // // //    still submitted, and the Zip Code box still fills state / country /
// // // //    district / taluk from the pincode exactly as before - it just does it out
// // // //    of sight now. The full Customer master screen still shows all of them, so
// // // //    nothing is lost from a record created here. */
// // // // const BILLING_ROWS = [
// // // //   ['billingAddressLine1', 'Address Line 1'],
// // // //   ['billingAddressLine2', 'Address Line 2'],
// // // //   ['billingAlternateContactNumber', 'Alternate Contact'],
// // // //   ['billingEmail', 'Email'],
// // // //   ['billingEmail2', 'Email 2'],
// // // //   ['billingWebsiteUrl', 'Website URL'],
// // // // ];

// // // // /* Names for the boxes the import can fill, used by the Excel preview table so
// // // //    it can say "City" rather than "billingCity". Only the keys the panel is able
// // // //    to produce need an entry. */
// // // // const IMPORT_LABELS = {
// // // //   gstNo: 'GST No', businessName: 'Business Name', shortName: 'Short Name',
// // // //   businessType: 'Business Type', firstName: 'Name',
// // // //   billingAddressLine1: 'Address Line 1', billingAddressLine2: 'Address Line 2',
// // // //   billingCity: 'City', billingDistrict: 'District', billingState: 'State',
// // // //   billingTaluk: 'Taluk', billingZipCode: 'Pin Code', billingCountry: 'Country',
// // // //   billingMobile: 'Mobile', billingAlternateContactNumber: 'Alternate Contact',
// // // //   billingLandline: 'Landline', billingFax: 'Fax',
// // // //   billingEmail: 'Email', billingEmail2: 'Email 2', billingWebsiteUrl: 'Website URL',
// // // // };

// // // // /* The panel is written against the SUPPLIER form, which has boxes this dialog
// // // //    does not, so what it hands back is translated before it is applied.

// // // //    Two things have to happen, and both are about not writing a value the form
// // // //    cannot show:

// // // //    1. UNKNOWN KEYS ARE DROPPED. The panel fills pan, gstRegDate, gstType and
// // // //       half a dozen other GST fields that only the supplier master holds. The
// // // //       server would drop them anyway - QUICK_FIELDS in app/api/customer/route.js
// // // //       is a whitelist - but leaving them in the form's state means the dialog is
// // // //       carrying values it never shows and cannot save, which is how a field
// // // //       quietly goes missing later.

// // // //    2. BUSINESS TYPE IS RE-READ. The panel maps the portal's Constitution of
// // // //       Business to the supplier dropdown's options - Proprietorship, LLP,
// // // //       Private Limited and so on. THIS dialog offers two, Registered and
// // // //       Un-Registered, so any of those would leave a required select showing
// // // //       blank. A pasted GST result means the customer is registered by
// // // //       definition, so that is what it is set to; without a GSTIN the operator's
// // // //       own choice is left alone.

// // // //    Everything else passes through untouched - the billing block lines up key
// // // //    for key, including the four boxes this dialog hides but still submits. */
// // // // const translateImport = (patch, blank) => {
// // // //   const out = {};
// // // //   Object.entries(patch).forEach(([key, value]) => {
// // // //     if (!(key in blank)) return;
// // // //     out[key] = value;
// // // //   });
// // // //   if (out.businessType !== undefined) {
// // // //     delete out.businessType;
// // // //   }
// // // //   if (String(patch.gstNo || '').trim()) out.businessType = 'Registered';
// // // //   return out;
// // // // };

// // // // function CustomerForm({
// // // //   values, setValues, typeOptions, typeLocked = false, onClose, onSave, saving,
// // // //   error = '', existingMatch = null, onUseExisting,
// // // // }) {
// // // //   const set = (key, value) => setValues((current) => ({ ...current, [key]: value }));
// // // //   const text = (key, label, required) => (
// // // //     <label className="f-label" key={key}>{label}
// // // //       <input className="f-input" value={values[key] || ''} required={required}
// // // //         onChange={(e) => set(key, e.target.value)} />
// // // //     </label>
// // // //   );

// // // //   return (
// // // //     <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/40 p-4">
// // // //       <form className="my-4 w-full max-w-4xl rounded bg-white p-4 shadow-xl" onSubmit={onSave}>
// // // //         <div className="mb-3 flex items-center justify-between border-b border-line pb-2">
// // // //           <h2 className="text-[15px] font-semibold">Add Customer</h2>
// // // //           <button type="button" aria-label="Close" onClick={onClose}><Icon name="x" size={18} /></button>
// // // //         </div>

// // // //         {error && (
// // // //           <div className="flash flash-err mb-3 flex flex-wrap items-center justify-between gap-2">
// // // //             <span>{error}</span>
// // // //             {existingMatch && onUseExisting && (
// // // //               <button
// // // //                 type="button"
// // // //                 className="btn btn-primary h-7 px-2.5 text-[12px]"
// // // //                 onClick={() => onUseExisting(existingMatch)}
// // // //               >
// // // //                 Use Existing ({customerLabel(existingMatch)})
// // // //               </button>
// // // //             )}
// // // //           </div>
// // // //         )}

// // // //         {/* SAME PANEL AS THE SUPPLIER FORM, not a copy of it - one GST parser
// // // //             and one Excel reader, so a fix to either reaches both screens.

// // // //             Every control inside it is type="button", which matters here in a
// // // //             way it does not on the supplier page: this dialog IS a form, and a
// // // //             bare button would submit the customer instead of opening the
// // // //             importer. Its own modals sit at z-[80], above this dialog's
// // // //             z-[60], so the paste box is not trapped behind it. */}
// // // //         <SupplierImportPanel
// // // //           subject="Customer"
// // // //           data={values}
// // // //           labels={IMPORT_LABELS}
// // // //           onApply={(patch) => setValues((current) => ({
// // // //             ...current,
// // // //             ...translateImport(patch, CUSTOMER_DEFAULTS),
// // // //           }))}
// // // //         />

// // // //         <div className="grid grid-cols-1 gap-x-4 gap-y-2 md:grid-cols-4">
// // // //           <label className="f-label">Type *<select className="f-input" value={values.typeId} onChange={(e) => set('typeId', e.target.value)} required disabled={typeLocked}>
// // // //             <option value="">Select...</option>{typeOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
// // // //           </select></label>
// // // //           <label className="f-label">Business Type *<select className="f-input" value={values.businessType} onChange={(e) => set('businessType', e.target.value)} required>
// // // //             <option>Registered</option><option>Un-Registered</option>
// // // //           </select></label>
// // // //           {/* GST NO and BUSINESS NAME belong to a REGISTERED customer, so they
// // // //               are shown only when Business Type says so. An un-registered
// // // //               walk-in has neither, and two boxes that can never be filled are
// // // //               two boxes in the way of a sale.

// // // //               Their values are NOT cleared here. Switching the dropdown is one
// // // //               click and easily a mis-click, and wiping an imported GSTIN and
// // // //               business name on the way past would mean pasting the portal
// // // //               result again; flipping back to Registered brings them straight
// // // //               back. What must not happen is SAVING them against a customer
// // // //               marked un-registered, and that is handled once at the point of
// // // //               save - see saveCustomer. */}
// // // //           {values.businessType === 'Registered' && text('gstNo', 'GST NO (ex: 22AAAAA0000A1Z5)')}
// // // //           {values.businessType === 'Registered' && text('businessName', 'Business Name *', true)}
// // // //           {/* Short Name is hidden, not removed - it stays in CUSTOMER_DEFAULTS
// // // //               and is still submitted, and the full Customer master screen still
// // // //               shows it. Same call as State / Country / District / Taluk / Fax
// // // //               below: the counter does not type it. */}
// // // //           {/* PREFIX and GENDER describe a PERSON. A registered customer is a
// // // //               business, so both are put away when Business Type says so - and
// // // //               dropped from what is saved, see saveCustomer. */}
// // // //           {values.businessType !== 'Registered' && <label className="f-label">Prefix<select className="f-input" value={values.prefix} onChange={(e) => {
// // // //             const next = e.target.value;
// // // //             /* one setValues, not set() twice: two calls in the same handler
// // // //                would each start from the same snapshot and the second would
// // // //                drop the first. */
// // // //             setValues((current) => ({
// // // //               ...current,
// // // //               prefix: next,
// // // //               gender: GENDER_FOR_PREFIX[next] || current.gender,
// // // //             }));
// // // //           }}>
// // // //             {/* <option>Mr.</option><option>Mrs.</option><option>Ms.</option><option>Dr.</option> */}
          
// // // //             <option>Mr.</option>
// // // //     <option>Mrs.</option>
// // // //     <option>Ms.</option>
// // // //     <option>Dr.</option>
// // // //     <option>Prof.</option>
// // // //     <option>CA</option>
// // // //     <option>Sr.</option>
// // // //     <option>Fr.</option>
// // // //     <option>M/s.</option>
// // // //           </select></label>}
// // // //           {/* ONE NAME BOX, not three. The counter is told a name - "Sagar
// // // //               Kumar" - and is not in a position to decide which part of it is a
// // // //               middle name; three boxes made that guess the operator's problem
// // // //               and slowed down a dialog that opens mid-sale.

// // // //               Everything typed goes into firstName, and middleName / lastName
// // // //               stay blank. Nothing downstream has to change for that: every
// // // //               place that shows a customer's name joins the three parts with a
// // // //               space and drops the empty ones - customerLabel above, the same
// // // //               composition in the Customer master and on the invoice - so a
// // // //               whole name in the first part reads back exactly as typed.

// // // //               They are still declared in CUSTOMER_DEFAULTS and still submitted,
// // // //               blank, because the Customer master screen keeps all three boxes
// // // //               and a record saved here has to open there without gaps. */}
// // // //           {/* NAME is who an UN-REGISTERED walk-in is. A registered customer is
// // // //               identified by its business - LABH FASHIONS, not the person at the
// // // //               counter - so the box is put away and Business Name above carries
// // // //               the required star instead. Exactly one identity field is asked
// // // //               for in either state, never none and never both. */}
// // // //           {values.businessType !== 'Registered' && text('firstName', 'Name *', true)}
// // // //           <label className="f-label">{/* a business was incorporated, not born - same field */}{values.businessType === 'Registered' ? 'Date of Incorporation' : 'DOB'}<input className="f-input" type="date" value={values.dob || ''} onChange={(e) => set('dob', e.target.value)} /></label>
// // // //           {values.businessType !== 'Registered' && <label className="f-label">Gender<select className="f-input" value={values.gender || ''} onChange={(e) => set('gender', e.target.value)}>
// // // //             <option value="">--Select Gender--</option><option>Male</option><option>Female</option><option>Other</option>
// // // //           </select></label>}
// // // //         </div>

// // // //         <div className="form-section-title mt-4 border-t border-line pt-3">Billing Details</div>
// // // //         <div className="grid grid-cols-1 gap-x-4 gap-y-2 md:grid-cols-4">
// // // //           {/* City and Zip keep their own field types: City is the searchable
// // // //               picker, and Zip auto-fills city / state / country / district /
// // // //               taluk, which is why it is not just another text box. */}
// // // //           <div><Field f={{ k: 'billingCity', label: 'City', type: 'city' }} value={values.billingCity} onChange={set} /></div>
// // // //           <div><Field f={{ k: 'billingZipCode', label: 'Pin Code', type: 'zip', fill: { city: 'billingCity', state: 'billingState', country: 'billingCountry', district: 'billingDistrict', taluk: 'billingTaluk' } }} value={values.billingZipCode} onChange={set} /></div>
// // // //           {text('billingMobile', 'Mobile *', true)}
// // // //           {BILLING_ROWS.map(([key, label]) => text(key, label))}
// // // //         </div>

// // // //         {/* Same free-text notes field as the full Customer form, where it sits
// // // //             below Shipping Details. This dialog has no shipping block, so it
// // // //             goes at the end. */}
// // // //         <div className="form-section-title mt-4 border-t border-line pt-3">Additional Details</div>
// // // //         <label className="f-label block">
// // // //           <textarea className="f-input f-textarea" value={values.additionalDetails || ''}
// // // //             placeholder="Any additional details about this customer"
// // // //             onChange={(e) => set('additionalDetails', e.target.value)} />
// // // //         </label>

// // // //         <div className="mt-4 flex justify-end gap-2">
// // // //           <button type="button" className="btn" onClick={onClose}>Cancel</button>
// // // //           <button className="btn btn-primary" disabled={saving}><Icon name="save" size={14} /> {saving ? 'Saving...' : 'Add Customer'}</button>
// // // //         </div>
// // // //       </form>
// // // //     </div>
// // // //   );
// // // // }

// // // // export default function PosTill() {
// // // //   const router = useRouter();
// // // //   const sp = useSearchParams();
// // // //   const { can, permsReady, isCompanyLocked, isLocationLocked, user } = useScope();
// // // //   /* Cashier accounts bill walk-in POS customers only: the Add Customer Type
// // // //      box is locked on the POS CUSTOMER contact type, and POST /api/customer
// // // //      refuses anything else from this role. */
// // // //   const isCashier = user?.role === 'Cashier';
// // // //   /* Cashiers bill at list price: the discount boxes stay VISIBLE but locked.
// // // //      POST/PUT /api/sell-pos reject discount values from this role server-side
// // // //      too, so the lock is presentation, not the enforcement. */
// // // //   const discountLocked = isCashier;
// // // //   const canReadSalesPerson = permsReady && can('/admin/staff-management/staff/salesperson', 'read');
// // // //   /* Cashiers bill walk-in customers, so the customer picker and the Add
// // // //      Customer dialog are part of the till for them even when the role has no
// // // //      Customer-master permission - POST /api/customer still pins their type
// // // //      to POS CUSTOMER server-side. */
// // // //   const canReadCustomer = permsReady && (isCashier || can('/admin/contact/customer', 'read'));
// // // //   const canCreateCustomer = canReadCustomer && (isCashier || can('/admin/contact/customer', 'create'));
// // // //   const canReadMasterStockReport = permsReady && can('/admin/report/master-stock-report', 'read');
// // // //   const canAdjustStock = permsReady && can('/admin/transaction/sell/pos', 'adjustStock');
// // // //   const canPosReturn = permsReady && can('/admin/transaction/sell/pos-return', 'create');
// // // //   const initialBusiness = sp.get('business') || '';
// // // //   const initialLocation = sp.get('location') || '';
// // // //   const finYear = sp.get('finYear') || '2026-2027';
// // // //   const exchangeReturnParam = sp.get('exchangeReturn') || '';
// // // //   /* ?invoice=<id> opens the till in EDIT mode for an existing POS bill -
// // // //      the list page's Edit action links here. Loaded once below; saving goes
// // // //      to PUT /api/sell-pos/<id> instead of creating a new invoice. */
// // // //   const editId = sp.get('invoice') || '';
// // // //   const [business, setBusiness] = useState(initialBusiness);
// // // //   const [businesses, setBusinesses] = useState([]);
// // // //   const [now, setNow] = useState(null);
// // // //   const [saleDate, setSaleDate] = useState('');
// // // //   const [locations, setLocations] = useState([]);
// // // //   const [location, setLocation] = useState(initialLocation);
// // // //   const [counters, setCounters] = useState([]);
// // // //   const [counter, setCounter] = useState('');
// // // //   /* Staff Management -> Sales Persons, via /api/options?ref=salesperson.
// // // //      Fetched ONLY when the role holds Sales Person read permission. */
// // // //   const { options: salesPeople } = useOptions(
// // // //     'salesperson',
// // // //     '',
// // // //     canReadSalesPerson && Boolean(business),
// // // //     { business, location },
// // // //   );

// // // //   const [salesPerson, setSalesPerson] = useState('');
// // // //   const [payMode, setPayMode] = useState('Cash');
// // // //   const [customerOptions, setCustomerOptions] = useState([{ value: 'walkin', label: 'Walk-in Customer' }]);
// // // //   const [customer, setCustomer] = useState('walkin');
// // // //   const [selectedCustomer, setSelectedCustomer] = useState(null);
// // // //   const [customerSearch, setCustomerSearch] = useState('');
// // // //   const [customerTypes, setCustomerTypes] = useState([]);
// // // //   /* The POS CUSTOMER contact type, matched on its label the same way the
// // // //      backend matches the stored name. Exact "POS CUSTOMER" wins over any
// // // //      other type that merely starts with POS. */
// // // //   const posCustomerType = useMemo(() => {
// // // //     const exact = customerTypes.find((o) => /^\s*pos\s*customer\s*$/i.test(String(o.label || '')));
// // // //     return exact || customerTypes.find((o) => /^\s*pos\b/i.test(String(o.label || ''))) || null;
// // // //   }, [customerTypes]);
// // // //   const posTypeId = posCustomerType?.value || '';
// // // //   const [showCustomerForm, setShowCustomerForm] = useState(false);
// // // //   const [customerForm, setCustomerForm] = useState(CUSTOMER_DEFAULTS);
// // // //   const [savingCustomer, setSavingCustomer] = useState(false);
// // // //   const [customerFormError, setCustomerFormError] = useState('');
// // // //   const [existingCustomerMatches, setExistingCustomerMatches] = useState([]);
// // // //   const [items, setItems] = useState([]);
// // // //   /* The highlighted bill line, by index. Arrow Up / Down moves THAT line up
// // // //      or down the bill - see the keyboard effect further down. Set by clicking
// // // //      a row, and to the newest line (index 0) whenever one is added. */
// // // //   const [activeRow, setActiveRow] = useState(null);
// // // //   const [itemSuggestions, setItemSuggestions] = useState([]);

// // // //   /* Line Wise Discount - the two footer boxes. Each applies ACROSS every line
// // // //      on the bill rather than storing a bill-level figure, which is what the
// // // //      "line wise" wording means: typing 10 here is the same as typing 10 into
// // // //      the Disc % column of every row.

// // // //      They are two ways of saying one thing, so setting either clears the other
// // // //      - leaving both filled would leave the operator no way to tell which one
// // // //      the lines actually took. */
// // // //   /* Shipping is entered through the "Add Shipping Charge" dialog and adds
// // // //      straight onto the net amount. Held as a committed value plus a draft so
// // // //      closing the dialog cancels rather than half-applies. */
// // // //   const [shipping, setShipping] = useState(0);
// // // //   const [shippingDraft, setShippingDraft] = useState('');
// // // //   const [showShipping, setShowShipping] = useState(false);
// // // //   const [lineDiscPct, setLineDiscPct] = useState('');
// // // //   const [lineDiscAmt, setLineDiscAmt] = useState('');

// // // //   function applyLineDiscountPct(value) {
// // // //     setLineDiscPct(value);
// // // //     setLineDiscAmt('');
// // // //     const pct = Math.max(0, Math.min(100, Number(value || 0) || 0));
// // // //     setItems((rows) => rows.map((row) => ({ ...row, discountPct: pct })));
// // // //   }

// // // //   /* An absolute amount is stored as the percentage that produces it, because
// // // //      every total on this screen is derived from discountPct (see `rows`). A
// // // //      line with no value to discount takes 0 rather than dividing by zero. */
// // // //   function applyLineDiscountAmt(value) {
// // // //     setLineDiscAmt(value);
// // // //     setLineDiscPct('');
// // // //     const amount = Math.max(0, Number(value || 0) || 0);
// // // //     setItems((rows) => rows.map((row) => {
// // // //       const gross = Number(row.rsp || 0) * Number(row.qty || 0);
// // // //       return { ...row, discountPct: gross > 0 ? Math.min(100, (amount / gross) * 100) : 0 };
// // // //     }));
// // // //   }
// // // //   const [selectedProduct, setSelectedProduct] = useState(null);
// // // //   const [previewImage, setPreviewImage] = useState(null);
// // // //   const [showMultiplePay, setShowMultiplePay] = useState(false);
// // // //   const [code, setCode] = useState('');
// // // //   const [msg, setMsg] = useState('');
// // // //   const [cashier, setCashier] = useState('');


// // // //   /* Held bills. Parked server-side (models/PosHold.js) rather than in
// // // //      localStorage so a hold survives a refresh or a crashed browser and can be
// // // //      picked up at another till on the same counter. */
// // // //   /* Exchange mode. Ticking it reveals the Invoice No box.

// // // //      ONLY THE FIRST line added afterwards is the return - that is the piece the
// // // //      customer is handing back against the invoice, so it is flagged isReturn,
// // // //      prints red and counts against the bill. Everything scanned after it is the
// // // //      replacement and behaves like a normal sale, so the net is
// // // //      "new goods minus returned goods" - the difference the customer actually
// // // //      pays. */
// // // //   const [showCalc, setShowCalc] = useState(false);
// // // //   const [isExchange, setIsExchange] = useState(false);
// // // //   /* The sale being exchanged against is CHOSEN, not typed: the operator scans
// // // //      the piece and picks which of its past sales it came from. */
// // // //   const [exchangePick, setExchangePick] = useState(null);   // { code, rows }
// // // //   const [exchangeBusy, setExchangeBusy] = useState(false);
// // // //   const scanRef = useRef(null);
// // // //   /* THE CASHIER'S OWN COUNTER (22-10-2026): set on Roles & Permissions ->
// // // //      Add User. When it is one of this location's counters it is picked for
// // // //      them and the dropdown is LOCKED on it - the cashier cannot change it
// // // //      (user, 22-10-2026). No assignment, or a location where their counter
// // // //      does not exist = the dropdown works as before. */
// // // //   const [assignedCounter, setAssignedCounter] = useState('');
// // // //   const counterChoices = counters;
// // // //   const counterLocked = Boolean(assignedCounter) && counters.some((c) => c.value === assignedCounter);
// // // //   useEffect(() => {
// // // //     if (counterLocked && counter !== assignedCounter) setCounter(assignedCounter);
// // // //   }, [counterLocked, assignedCounter, counter]);
// // // //   /* a bill save in flight - see submitPayment (user, 22-10-2026) */
// // // //   const submittingRef = useRef(false);
// // // //   const [submitting, setSubmitting] = useState(false);
// // // //   /* 'qty' | 'scan' | null - where the cursor should go once the row just
// // // //      added has been rendered. Cleared as soon as it has been honoured. */
// // // //   const [focusAfterAdd, setFocusAfterAdd] = useState(null);
// // // //   const [editMeta, setEditMeta] = useState(null);
// // // //   const [showReturnModal, setShowReturnModal] = useState(false);
// // // //   const [returnModalExchangeHint, setReturnModalExchangeHint] = useState(false);
// // // //   const [exchangeInvoiceId, setExchangeInvoiceId] = useState('');
// // // //   const [exchangeParentNo, setExchangeParentNo] = useState('');
// // // //   const [exchangeReturnId, setExchangeReturnId] = useState('');
// // // //   const [exchangeReturnNo, setExchangeReturnNo] = useState('');
// // // //   const [exchangeReason, setExchangeReason] = useState('Exchange');
// // // //   const [holds, setHolds] = useState([]);
// // // //   const [showHolds, setShowHolds] = useState(false);
// // // //   const [holding, setHolding] = useState(false);

// // // //   /* Scanner plumbing. intent SELL makes the server apply the till's rules -
// // // //      in stock, at THIS location, not already sold. */
// // // //   const beep = useScanSound();
// // // //   /* Runs after the new row is on screen - see setFocusAfterAdd above. Rows are
// // // //      newest-first, so the one just added is index 0. */
// // // //   useEffect(() => {
// // // //     if (!focusAfterAdd) return;
// // // //     if (focusAfterAdd === 'qty') document.querySelector('[data-qty-row="0"]')?.focus();
// // // //     else scanRef.current?.focus();
// // // //     setFocusAfterAdd(null);
// // // //   }, [focusAfterAdd, items]);

// // // //   /* Ticking Exchange puts the cursor in the scan box - the next thing the
// // // //      operator does is scan what is coming back. */
// // // //   useEffect(() => { if (isExchange) scanRef.current?.focus(); }, [isExchange]);

// // // //   /* A returned piece is SOLD, not in stock, so it cannot be scanned with the
// // // //      till's SELL rules - that is what produced "already sold". The return leg
// // // //      uses POS_RETURN, which requires the unit to be sold AND to have been sold
// // // //      on this very invoice. */
// // // //   const { lookup: lookupReturn } = useBarcodeLookup({
// // // //     business, location, intent: 'POS_RETURN', invoiceId: exchangeInvoiceId,
// // // //   });

// // // //   const { lookup: lookupBarcode, busy: scanBusy } = useBarcodeLookup({
// // // //     business, location, intent: 'SELL',
// // // //   });

// // // //   useEffect(() => {
// // // //     const current = new Date();
// // // //     setNow(current);
// // // //     setSaleDate(current.toISOString().slice(0, 10));
// // // //     const timer = setInterval(() => setNow(new Date()), 30000);
// // // //     return () => clearInterval(timer);
// // // //   }, []);

// // // //   /* Things that do not depend on the chosen business. */
// // // //   useEffect(() => {
// // // //     const json = (url) => fetch(url).then((r) => r.json());
// // // //     json('/api/auth/me').then((d) => {
// // // //       setCashier(d.user ? `${d.user.name} (Cashier)` : '');
// // // //       setAssignedCounter(d.user?.counterId || '');
// // // //     }).catch(() => {});
// // // //     json('/api/options?ref=business').then((d) => {
// // // //       const options = d.options || [];
// // // //       setBusinesses(options);
// // // //       if (!business) setBusiness(options.find((option) => option.isDefault)?.value || options[0]?.value || '');
// // // //     }).catch(() => {});
// // // //   }, []);

// // // //   /* Everything scoped to the chosen business.

// // // //      Held until `business` is actually set. It used to fire on the first render
// // // //      too, when business is still '' - and /api/options applies no business
// // // //      filter for an empty value, so that call came back with EVERY location in
// // // //      the database. Whichever of the two responses landed last won, which is why
// // // //      the picker showed all locations until the page was reloaded.

// // // //      `off` discards a response whose business is no longer the selected one, so
// // // //      a slow reply for the previous branch cannot overwrite the current list. */
// // // //   useEffect(() => {
// // // //     if (!business) { setLocations([]); setCustomerTypes([]); return undefined; }

// // // //     let off = false;
// // // //     const json = (url) => fetch(url, { cache: 'no-store' }).then((r) => r.json());

// // // //     json(`/api/options?ref=companylocations&business=${business}`).then((d) => {
// // // //       if (off) return;
// // // //       const options = d.options || [];
// // // //       setLocations(options);
// // // //       if (!location && options[0]) setLocation(options[0].value);
// // // //     }).catch(() => {});

// // // //     if (canReadCustomer) {
// // // //       json(`/api/options?ref=contact-type-customer&business=${business}`)
// // // //         .then((d) => { if (!off) setCustomerTypes(d?.options || []); })
// // // //         .catch(() => {});
// // // //     } else {
// // // //       setCustomerTypes([]);
// // // //     }

// // // //     return () => { off = true; };
// // // //   }, [business, canReadCustomer]);

// // // //   /* EDIT MODE - load the stored bill into the till once. Stored items keep
// // // //      the till's own row fields (the POST spread them through), so they map
// // // //      straight back; barcodeNo/itemName/rate are the server's canonical
// // // //      spellings and are aliased onto the names the grid reads. */
// // // //   const editLoadedRef = useRef(false);
// // // //   const reloadEditMeta = useCallback(async (id) => {
// // // //     if (!id) return;
// // // //     try {
// // // //       const r = await fetch(`/api/sell-pos/${id}`, { cache: 'no-store' });
// // // //       const d = await r.json();
// // // //       if (!d?.doc) return;
// // // //       const doc = d.doc;
// // // //       setEditMeta({
// // // //         invoiceNo: doc.invoiceNo || '',
// // // //         payments: Array.isArray(doc.payments) ? doc.payments : [],
// // // //         sellNote: doc.sellNote || '',
// // // //         staffNote: doc.staffNote || '',
// // // //         salesChannel: doc.salesChannel || '',
// // // //         returns: Array.isArray(doc.returns) ? doc.returns : [],
// // // //       });
// // // //     } catch { /* ignore reload failure */ }
// // // //   }, []);

// // // //   useEffect(() => {
// // // //     if (!editId || editLoadedRef.current) return;
// // // //     editLoadedRef.current = true;
// // // //     let off = false;
// // // //     fetch(`/api/sell-pos/${editId}`, { cache: 'no-store' })
// // // //       .then((r) => r.json())
// // // //       .then((d) => {
// // // //         if (off || !d?.doc) return;
// // // //         const doc = d.doc;
// // // //         setEditMeta({
// // // //           invoiceNo: doc.invoiceNo || '',
// // // //           payments: Array.isArray(doc.payments) ? doc.payments : [],
// // // //           sellNote: doc.sellNote || '',
// // // //           staffNote: doc.staffNote || '',
// // // //           salesChannel: doc.salesChannel || '',
// // // //           returns: Array.isArray(doc.returns) ? doc.returns : [],
// // // //         });
// // // //         setBusiness(String(doc.businessId || business));
// // // //         setLocation(String(doc.locationId || location));
// // // //         setSaleDate(doc.date ? String(doc.date).slice(0, 10) : saleDate);
// // // //         setCounter(doc.counterId ? String(doc.counterId) : '');
// // // //         setPayMode(doc.billingType || 'Cash');
// // // //         setShipping(Number(doc.shipping || 0));
// // // //         if (doc.customerId && doc.customerSnapshot) {
// // // //           const cid = String(doc.customerId);
// // // //           setCustomerOptions((opts) => [
// // // //             { value: cid, label: customerLabel(doc.customerSnapshot), customer: doc.customerSnapshot },
// // // //             ...opts.filter((o) => o.value !== cid && o.value !== 'walkin'),
// // // //           ]);
// // // //         }
// // // //         setCustomer(doc.customerId ? String(doc.customerId) : 'walkin');
// // // //         setSelectedCustomer(doc.customerSnapshot || null);
// // // //         setCustomerSearch('');
// // // //         const spId = String((doc.items || []).find((l) => l.salesPerson)?.salesPerson || '');
// // // //         if (spId) setSalesPerson(spId);
// // // //         setItems((doc.items || []).map((l) => ({
// // // //           ...l,
// // // //           barcode: l.barcode || l.barcodeNo || '',
// // // //           name: l.name || l.itemName || '',
// // // //           rsp: l.rsp ?? l.rate ?? '',
// // // //         })));
// // // //       })
// // // //       .catch(() => {});
// // // //     return () => { off = true; };
// // // //     // eslint-disable-next-line react-hooks/exhaustive-deps
// // // //   }, [editId]);

// // // //   /* Load an existing PosReturn credit note onto a fresh exchange bill when
// // // //      opened via /admin/pos/add?exchangeReturn=<posReturnId>. */
// // // //   const exchangeReturnLoadedRef = useRef('');
// // // //   useEffect(() => {
// // // //     if (editId || !exchangeReturnParam || exchangeReturnLoadedRef.current === exchangeReturnParam) return;
// // // //     exchangeReturnLoadedRef.current = exchangeReturnParam;
// // // //     let off = false;
// // // //     fetch(`/api/sell-pos-return/${exchangeReturnParam}`, { cache: 'no-store' })
// // // //       .then((r) => r.json())
// // // //       .then((d) => {
// // // //         if (off || !d?.doc) return;
// // // //         const ret = d.doc;
// // // //         if (ret.exchangeInvoiceId) {
// // // //           setMsg(`Credit note ${ret.invoiceNo || ''} was already used on exchange invoice ${ret.exchangeInvoiceNo || ''}.`);
// // // //           return;
// // // //         }
// // // //         if (ret.businessId) setBusiness(String(ret.businessId));
// // // //         if (ret.locationId) setLocation(String(ret.locationId));
// // // //         if (ret.customerId) setCustomer(String(ret.customerId));
// // // //         setIsExchange(true);
// // // //         setExchangeReturnId(String(ret._id));
// // // //         setExchangeReturnNo(ret.invoiceNo || '');
// // // //         setExchangeInvoiceId(ret.parentInvoiceId ? String(ret.parentInvoiceId) : '');
// // // //         setExchangeParentNo(ret.parentInvoice || '');
// // // //         setExchangeReason(ret.reason || 'Exchange');
// // // //         setItems((ret.items || []).map((l) => ({
// // // //           itemId: l.originalItemId || l.barcodeNo,
// // // //           barcodeNo: l.barcodeNo || '',
// // // //           barcode: l.barcodeNo || '',
// // // //           code: l.itemCode || l.code || '',
// // // //           itemCode: l.itemCode || l.code || '',
// // // //           name: l.itemName || l.description || l.itemCode || '',
// // // //           itemName: l.itemName || '',
// // // //           description: l.description || l.itemName || '',
// // // //           hsn: l.hsn || '',
// // // //           gst: Number(l.gst || 0),
// // // //           uom: l.uom || '',
// // // //           uomType: l.uomType || '',
// // // //           qty: Number(l.qty || 1),
// // // //           closing: Number(l.qty || 1),
// // // //           rsp: Number(l.rsp ?? l.rate ?? 0),
// // // //           rate: Number(l.rate ?? l.rsp ?? 0),
// // // //           discountPct: Number(l.discountPct || 0),
// // // //           salesPerson: l.salesPerson ? String(l.salesPerson) : '',
// // // //           image: l.image || '',
// // // //           isReturn: true,
// // // //           creditLocked: true,
// // // //         })));
// // // //         setMsg(`Exchange credit note ${ret.invoiceNo || ''} loaded. Scan new replacement items to complete exchange.`);
// // // //       })
// // // //       .catch(() => {});
// // // //     return () => { off = true; };
// // // //   }, [editId, exchangeReturnParam]);

// // // //   function changeBusiness(value) {
// // // //     setBusiness(value);
// // // //     setLocation('');
// // // //     /* the sales person picked belongs to the previous business */
// // // //     setSalesPerson('');
// // // //     setCustomer('walkin');
// // // //     setSelectedCustomer(null);
// // // //     setCustomerSearch('');
// // // //     setCustomerOptions([{ value: 'walkin', label: 'Walk-in Customer' }]);
// // // //     setRedeemPoints(0);
// // // //     setLoyalty(null);
// // // //   }

// // // //   useEffect(() => {
// // // //     fetch(`/api/pos-counter?perPage=200&business=${business}&location=${location}`).then((r) => r.json()).then((d) => setCounters((d.rows || [])
// // // //       /* the master offers Active / Inactive; retiring a counter should take
// // // //          it off the till, not just out of the master list */
// // // //       .filter((r) => String(r.status || 'Active').toLowerCase() !== 'inactive')
// // // //       .map((r) => ({ value: String(r._id), label: r.counterName })))).catch(() => {});
// // // //   }, [business, location]);

// // // //   useEffect(() => {
// // // //     if (!permsReady) return;
// // // //     if (!canReadCustomer) {
// // // //       setCustomer('walkin');
// // // //       setSelectedCustomer(null);
// // // //       setCustomerSearch('');
// // // //       setCustomerTypes([]);
// // // //       setShowCustomerForm(false);
// // // //       setCustomerOptions([{ value: 'walkin', label: 'Walk-in Customer' }]);
// // // //     }
// // // //     if (!canReadSalesPerson) {
// // // //       setSalesPerson('');
// // // //       setItems((rows) => (rows.some((r) => r.salesPerson) ? rows.map((r) => (r.salesPerson ? { ...r, salesPerson: '' } : r)) : rows));
// // // //     }
// // // //   }, [permsReady, canReadCustomer, canReadSalesPerson]);

// // // //   useEffect(() => {
// // // //     if (!canReadCustomer) {
// // // //       setCustomerOptions([{ value: 'walkin', label: 'Walk-in Customer' }]);
// // // //       return undefined;
// // // //     }
// // // //     const selectedOption = customer && customer !== 'walkin' && selectedCustomer
// // // //       ? { value: customer, label: customerLabel(selectedCustomer), customer: selectedCustomer }
// // // //       : null;
// // // //     const baseOptions = selectedOption
// // // //       ? [selectedOption, { value: 'walkin', label: 'Walk-in Customer' }]
// // // //       : [{ value: 'walkin', label: 'Walk-in Customer' }];

// // // //     const query = customerSearch.trim();
// // // //     if (!query || !business) {
// // // //       setCustomerOptions(baseOptions);
// // // //       return undefined;
// // // //     }

// // // //     let off = false;
// // // //     const timer = setTimeout(() => {
// // // //       fetch(`/api/customer?perPage=30&business=${business}&search=${encodeURIComponent(query)}`)
// // // //         .then((r) => r.json())
// // // //         .then((d) => {
// // // //           if (off) return;
// // // //           const rows = d.rows || [];
// // // //           if (rows.length) {
// // // //             const matched = rows.map((r) => ({ value: String(r._id), label: customerLabel(r), customer: r }));
// // // //             setCustomerOptions(
// // // //               matched.some((m) => m.value === 'walkin')
// // // //                 ? matched
// // // //                 : [...matched, { value: 'walkin', label: 'Walk-in Customer' }]
// // // //             );
// // // //           } else {
// // // //             setCustomerOptions([
// // // //               ...(canCreateCustomer ? [{ value: 'add-customer', label: 'Add Customer', addCustomer: true }] : []),
// // // //               { value: 'walkin', label: 'Walk-in Customer' },
// // // //             ]);
// // // //           }
// // // //         })
// // // //         .catch(() => {});
// // // //     }, 250);

// // // //     return () => { off = true; clearTimeout(timer); };
// // // //   }, [business, customerSearch, customer, selectedCustomer, canReadCustomer, canCreateCustomer]);

// // // //   /* Item suggestions for the scan box.

// // // //      THE CLEANUP HAS TO CANCEL THE ANSWER, NOT JUST THE TIMER. Clearing the
// // // //      timeout alone left a request that had already gone out still running, and
// // // //      its `.then` fired after the box had been emptied - so scanning an item
// // // //      added the line, cleared the box, and then the dropdown reopened over an
// // // //      empty search with the previous query's results still in it. `off` is
// // // //      checked before every setState, which is the same guard the business /
// // // //      location effect above uses. */
// // // //   useEffect(() => {
// // // //     const query = code.trim();
// // // //     if (!query || !business || !location) { setItemSuggestions([]); return undefined; }

// // // //     let off = false;
// // // //     const timer = setTimeout(() => {
// // // //       fetch(`/api/inventory-barcode-list?perPage=10&groupBy=barcode&business=${business}&location=${location}&search=${encodeURIComponent(query)}`)
// // // //         .then((r) => r.json())
// // // //         .then((d) => { if (!off) setItemSuggestions(d.rows || []); })
// // // //         .catch(() => { if (!off) setItemSuggestions([]); });
// // // //     }, 250);

// // // //     return () => { off = true; clearTimeout(timer); };
// // // //   }, [business, location, code]);

// // // //   function updateItem(index, key, value) {
// // // //     setItems((rows) => rows.map((row, i) => {
// // // //       if (i !== index) return row;
// // // //       if (row.creditLocked && (key === 'qty' || key === 'rsp' || key === 'discountPct')) return row;
// // // //       return { ...row, [key]: value };
// // // //     }));
// // // //   }

// // // //   /* STOCK ISSUE and STOCK ADDITION are opposite directions of the same
// // // //      adjustment, so a line can be one or the other but never both.

// // // //      Ticking one CLEARS the other rather than refusing the click: an operator
// // // //      who ticks Addition on a line already marked Issue is correcting the
// // // //      direction, not making a mistake to be told about, and a checkbox that
// // // //      silently does nothing is worse than one that moves.

// // // //      Both unticked stays valid, and is the ordinary case - a line that is
// // // //      simply being sold adjusts no stock in either direction.

// // // //      Enforced here rather than at the server, which files ONE ADJUSTMENT PER
// // // //      FLAG (see registerEntry in app/api/sell-pos/route.js). A line carrying
// // // //      both produced a Subtraction and an Addition of the same quantity: they
// // // //      cancel out, so the stock is right, but the Stock Adjustment screen is
// // // //      left holding two documents that together describe nothing. The server
// // // //      still reads the two flags independently, so a bill saved before this
// // // //      change is unaffected.

// // // //      Only FABRICS and PLAIN FABRICS lines may take a Stock - / + (user,
// // // //      30-10-2026); the boxes are disabled on every other line. AND the user
// // // //      must have the adjustStock permission for POS. */
// // // //   const stockAdjustable = (row) => canAdjustStock && ['FABRICS', 'PLAIN FABRICS']
// // // //     .includes(String((row && row.groupName) || '').trim().toUpperCase());
// // // //   function setStockFlag(index, key, checked) {
// // // //     const other = key === 'stockIssue' ? 'stockAddition' : 'stockIssue';
// // // //     setItems((rows) => rows.map((row, i) => (
// // // //       i === index && stockAdjustable(row)
// // // //         ? { ...row, [key]: checked, [other]: checked ? false : row[other] }
// // // //         : row
// // // //     )));
// // // //   }

// // // //   /* ==================================================== scanning ========

// // // //      A scan now goes to /api/barcode/scan with intent SELL, so the SERVER
// // // //      decides whether the unit may be sold: it refuses one that is already
// // // //      sold, one that is in transit on a transfer, and one held at another
// // // //      location, and says which. The till previously searched the barcode LIST
// // // //      and took the first row, which reported none of that - a barcode already
// // // //      billed at the next counter came back looking perfectly sellable.

// // // //      Falls back to the item master only when the code is not a barcode at
// // // //      all, which is how a loose item or a search by name still reaches the
// // // //      bill.
// // // //      ==================================================================== */
// // // //   /* ARROW UP / DOWN REORDER THE BILL.

// // // //      The highlighted line (activeRow) swaps places with the one above or
// // // //      below it, and stays highlighted so it can be walked further. Nothing
// // // //      about the line changes - only its position on the bill.

// // // //      Keys aimed at a real field are left alone: the Qty / RSP / Disc boxes
// // // //      and the dropdowns use the arrows themselves. The scan box is the one
// // // //      exception, because an arrow there does nothing - unless its suggestion
// // // //      list is open. */
// // // //   useEffect(() => {
// // // //     function onKey(e) {
// // // //       if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
// // // //       if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
// // // //       const el = e.target;
// // // //       const tag = String(el?.tagName || '').toLowerCase();
// // // //       const inField = tag === 'input' || tag === 'textarea' || tag === 'select' || el?.isContentEditable;
// // // //       if (inField && el?.dataset?.scanTarget === undefined) return;
// // // //       if (inField && itemSuggestions.length) return;
// // // //       if (activeRow === null) return;

// // // //       const to = activeRow + (e.key === 'ArrowUp' ? -1 : 1);
// // // //       if (to < 0 || to >= items.length) return;
// // // //       e.preventDefault();
// // // //       setItems((rows) => {
// // // //         const next = [...rows];
// // // //         [next[activeRow], next[to]] = [next[to], next[activeRow]];
// // // //         return next;
// // // //       });
// // // //       setActiveRow(to);
// // // //     }
// // // //     window.addEventListener('keydown', onKey);
// // // //     return () => window.removeEventListener('keydown', onKey);
// // // //   }, [activeRow, items.length, itemSuggestions.length]);

// // // //   /* Esc = BILL IT. With items on the bill and nothing else open, Esc opens
// // // //      the payment popup (Multiple Pay); Esc again closes it back to the bill.
// // // //      Any other popup open (calculator, held bills, customer form, shipping,
// // // //      image preview) keeps Esc for itself. */
// // // //   /* MANDATORY BEFORE PAY (user, 21-10-2026): a sales person on every line
// // // //      (the header pick fills new lines; each line can also be set on its own),
// // // //      the cash counter and the cashier. Checked when Pay is clicked, before
// // // //      the payment popup opens, and again on submit. '' = all present. */
// // // //   const noSalesPerson = canReadSalesPerson ? items.filter((item) => !item.salesPerson).length : 0;
// // // //   /* a quantity on every line - an MTR line can be left at 0 or "0." while typing (22-10-2026) */
// // // //   const noQty = items.some((item) => !(Number(item.qty) > 0));
// // // //   const overReturnQtyItem = items.find(
// // // //     (item) => item.isReturn && Number(item.closing || 0) > 0 && Number(item.qty || 0) > Number(item.closing) + 0.0005
// // // //   );
// // // //   const payBlockMsg = noQty ? 'Please enter the quantity on every line.'
// // // //     : overReturnQtyItem
// // // //     ? `Return quantity for ${overReturnQtyItem.barcodeNo || overReturnQtyItem.name} cannot exceed ${overReturnQtyItem.closing}.`
// // // //     : noSalesPerson
// // // //     ? (noSalesPerson === items.length ? 'Please select the Sales Person.' : 'Please select the Sales Person on every line (' + noSalesPerson + ' line(s) missing).')
// // // //     : !counter ? 'Please select the Cash Counter.'
// // // //       : !String(cashier || '').trim() ? 'Cashier is missing - please log in again.' : '';
// // // //   /* TOP SALES PERSON -> ROWS (user, 21-10-2026): picking it at the top also
// // // //      sets it on the item rows already on the bill that are empty or still
// // // //      carry the previous top pick; a row set by hand to someone else keeps
// // // //      its own. New scans take the top pick as before. */
// // // //   function pickHeaderSalesPerson(value) {
// // // //     if (!canReadSalesPerson) return;
// // // //     const previous = salesPerson;
// // // //     setSalesPerson(value);
// // // //     setItems((rows) => rows.map((row) => (!row.salesPerson || row.salesPerson === previous ? { ...row, salesPerson: value || '' } : row)));
// // // //   }
// // // //   function openPay() {
// // // //     if (payBlockMsg) { setMsg(payBlockMsg); beep('err'); return; }
// // // //     setShowMultiplePay(true);
// // // //   }

// // // //   useEffect(() => {
// // // //     function onEsc(e) {
// // // //       if (e.key !== 'Escape') return;
// // // //       if (showMultiplePay) { e.preventDefault(); setShowMultiplePay(false); return; }
// // // //       if (showCalc || showHolds || showCustomerForm || showShipping || previewImage) return;
// // // //       if (!items.length) return;
// // // //       e.preventDefault();
// // // //       openPay();
// // // //     }
// // // //     window.addEventListener('keydown', onEsc);
// // // //     return () => window.removeEventListener('keydown', onEsc);
// // // //     // eslint-disable-next-line react-hooks/exhaustive-deps
// // // //   }, [showMultiplePay, showCalc, showHolds, showCustomerForm, showShipping, previewImage, items.length, payBlockMsg]);

// // // //   const scannedCodes = useMemo(
// // // //     () => items.map((row) => row.barcodeNo).filter(Boolean),
// // // //     [items]
// // // //   );

// // // //   /* The same list, but readable BEFORE React has re-rendered.

// // // //      scannedCodes above is state-derived, and a scan is asynchronous: three
// // // //      quick triggers of a scanner all start while `items` is still empty, all
// // // //      send `scanned: []`, and the server's duplicate check has nothing to catch
// // // //      them with - so one piece of stock lands on the bill three times.

// // // //      This ref is appended the instant a line is accepted, so the second scan
// // // //      sees the first. It is re-derived from `items` whenever they change, which
// // // //      is what lets a removed row be scanned again and what clears it on Clear
// // // //      Screen and after a sale. */
// // // //   const scannedRef = useRef([]);
// // // //   useEffect(() => { scannedRef.current = scannedCodes; }, [scannedCodes]);

// // // //   const addScanned = useCallback(async (raw) => {
// // // //     /* ALWAYS SEARCHED IN CAPITALS (user, 26-10-2026). The app shows every
// // // //        text box in capitals (globals.css) but a small-letter value stayed
// // // //        small, and the barcode match is exact - so a typed "7a3075" looked
// // // //        like 7A3075 yet came back "No item or barcode found". Barcodes are
// // // //        stored in capitals; item / name searches ignore case anyway. */
// // // //     const query = String(raw || '').trim().toUpperCase();
// // // //     if (!query) return;

// // // //     /* An exchange line has to be traceable to the sale it is coming back
// // // //        from, so the invoice number is collected before anything is scanned. */


// // // //     if (!business || !location) {
// // // //       setMsg('Choose the business and location before scanning.');
// // // //       beep('err');
// // // //       return;
// // // //     }

// // // //     /* The FIRST line of an exchange is the piece coming back, so it is looked
// // // //        up as a return (sold, on this invoice). Everything after it is the
// // // //        replacement and goes through the normal SELL rules. */
// // // //     const isReturnLeg = isExchange && !items.some((r) => r.isReturn);

// // // //     /* Exchange: the piece decides the invoice, not the other way round. Its
// // // //        past sales are listed and the operator picks one; the actual return scan
// // // //        runs from that choice in takeExchangePick(). */
// // // //     if (isReturnLeg) {
// // // //       setExchangeBusy(true);
// // // //       try {
// // // //         const qs = new URLSearchParams({ code: query, business, location: location || '' });
// // // //         const r = await fetch('/api/sell-pos/recent?' + qs, { cache: 'no-store' });
// // // //         const d = await r.json();
// // // //         const rows = d.rows || [];
// // // //         if (!rows.length) {
// // // //           setMsg(`No past sale found for "${query}".`);
// // // //           beep('err');
// // // //           return;
// // // //         }
// // // //         setExchangePick({ code: query, rows });
// // // //         setCode('');
// // // //       } catch {
// // // //         setMsg('Could not look up past sales for that item.');
// // // //         beep('err');
// // // //       } finally {
// // // //         setExchangeBusy(false);
// // // //       }
// // // //       return;
// // // //     }

// // // //     const res = await lookupBarcode(query, scannedRef.current);

// // // //     if (res.ok) {
// // // //       addBarcodeUnit(res.unit);
// // // //       return;
// // // //     }

// // // //     /* A code the barcode engine does not recognise may still be an item
// // // //        code or a product name - fall through to the item master. Anything
// // // //        else is a real refusal and must be shown, not swallowed. */
// // // //     if (res.code !== 'BARCODE_NOT_FOUND') {
// // // //       setMsg(res.error);
      
// // // //       beep('err');
// // // //       return;
// // // //     }

// // // //     try {
// // // //       const response = await fetch(`/api/item?perPage=10&business=${business}&search=${encodeURIComponent(query)}`);
// // // //       const data = await response.json();
// // // //       const hit = (data.rows || [])[0];
// // // //       if (!hit) { setMsg(`No item or barcode found for "${query}"`); beep('err'); return; }

// // // //       const detail = await fetch(`/api/item/${hit._id}/detail`).then((r) => r.json()).catch(() => ({}));
// // // //       const item = detail.item || {};
// // // //       const product = {
// // // //         itemId: hit._id, barcodeNo: '', barcode: '',
// // // //         code: item.itemCode || hit.itemCode || hit.name,
// // // //         itemCode: item.itemCode || hit.itemCode || '',
// // // //         name: item.name || hit.name,
// // // //         description: item.description || hit.description || item.name || hit.name,
// // // //         hsn: item.hsnCode || '', gst: Number(item.slabs?.[0]?.igst || 0), qty: 1,
// // // //         rsp: Math.trunc(Number(item.rsp ?? hit.rsp ?? 0)), discountPct: 0, image: hit.image || '',
// // // //         uom: item.uom || '', salesPerson: canReadSalesPerson ? (salesPerson || '') : '',
// // // //       };
// // // //       setItems((rows) => [{ ...product, isReturn: isExchange && !rows.some((r) => r.isReturn) }, ...rows]);
// // // //       setActiveRow(0);
// // // //       setSelectedProduct(product);
// // // //       setCode(''); setMsg('');
// // // //       beep('ok');
// // // //     } catch {
// // // //       setMsg('Item lookup failed');
// // // //       beep('err');
// // // //     }
// // // //   }, [business, location, lookupBarcode, scannedCodes, salesPerson, beep, isExchange, items]);

// // // //   /* The physical scanner: listens on the window, so it works with focus
// // // //      anywhere on the till - which is the requirement that the operator should
// // // //      not have to click into the search box first. */
// // // //   useScanner(addScanned, { enabled: Boolean(business && location) });

// // // //   /* Kept as the name the search box and the suggestion list already call. */
// // // //   function scan() { return addScanned(code); }

// // // //   /* The operator has chosen which sale the piece is coming back from. The scan
// // // //      runs now, against THAT invoice, so the engine still refuses a piece that
// // // //      was not sold on it. The line inherits the sales person off the chosen sale
// // // //      - a return belongs to whoever made it, not to whoever is at the till. */
// // // //   async function takeExchangePick(row) {
// // // //     setExchangeBusy(true);
// // // //     try {
// // // //       setExchangeInvoiceId(row._id);
// // // //       setExchangeParentNo(row.invoiceNo || '');
// // // //       const res = await lookupReturn(row.barcodeNo || exchangePick?.code || '', []);
// // // //       if (!res.ok) { setMsg(res.error); beep('err'); return; }
// // // //       addBarcodeUnit(res.unit, {
// // // //         ...(row.salesPerson ? { salesPerson: row.salesPerson } : {}),
// // // //         ...(Number(row.qty) > 0 && Number(row.qty) < 1 ? { qty: Number(row.qty) } : {}),
// // // //       });
// // // //       setExchangePick(null);
// // // //       beep('ok');
// // // //     } finally {
// // // //       setExchangeBusy(false);
// // // //     }
// // // //   }

// // // //   /* Adds a unit the server has just validated. Newest first, so the piece just
// // // //      scanned is the top row and the operator does not have to look down a long
// // // //      bill to confirm it landed.

// // // //      Exchange is unaffected: isReturn is decided from what is already on the
// // // //      bill, not from position, so the first piece scanned is still the return
// // // //      however the rows are ordered - it just sits at the BOTTOM once other
// // // //      lines are added on top of it. */
// // // //   /* `overrides` lets the exchange leg carry values belonging to the ORIGINAL
// // // //      sale rather than to current till state - the sales person being the one
// // // //      that matters. */
// // // //   function addBarcodeUnit(unit, overrides = {}) {
// // // //     /* Last gate before the row is pushed. The server refuses a repeat scan
// // // //        too, but two scans that overlap can both pass it - see scannedRef.

// // // //        The exchange RETURN leg is exempt, worked out exactly as setItems below
// // // //        works out `isReturn`: the first line of an exchange is the piece coming
// // // //        back, and it must be allowed on even if that barcode is somehow already
// // // //        listed. Everything after it is an ordinary sale and is checked. */
// // // //     const isReturnLeg = isExchange && !items.some((r) => r.isReturn);
// // // //     const already = unit.barcodeNo
// // // //       && !isReturnLeg
// // // //       && scannedRef.current.some((b) => String(b) === String(unit.barcodeNo));
// // // //     if (already) {
// // // //       setMsg('Barcode ' + unit.barcodeNo + ' is already on this bill.');
// // // //       beep('err');
// // // //       setCode('');
// // // //       setItemSuggestions([]);
// // // //       return;
// // // //     }
// // // //     if (unit.barcodeNo) scannedRef.current = [...scannedRef.current, unit.barcodeNo];

// // // //     const product = {
// // // //       itemId: unit._id,
// // // //       barcodeNo: unit.barcodeNo,
// // // //       barcode: unit.barcodeNo,
// // // //       code: unit.itemCode || unit.itemName,
// // // //       itemCode: unit.itemCode || '',
// // // //       name: unit.itemName || unit.description || unit.itemCode,
// // // //       itemName: unit.itemName || unit.description || unit.itemCode,
// // // //       description: unit.description || unit.itemName || '',
// // // //       hsn: unit.hsn || '',
// // // //       gst: Number(unit.gst || 0),
// // // //       uom: unit.uom || '',
// // // //       uomType: unit.uomType || '',
// // // //       /* the label's group - decides whether the Stock - / + boxes are offered (30-10-2026) */
// // // //       groupName: unit.groupName || '',
// // // //       batchType: unit.batchType || '',
// // // //       /* Always starts at 1 - the customer is usually buying one of what was
// // // //          scanned, and a batch barcode holding 16 metres should not bill all 16
// // // //          because it was passed over the scanner.

// // // //          The unit's full quantity is still carried, as `closing` below: it is
// // // //          the ceiling the stepper enforces, so 1 to 16 is reachable but 17 is
// // // //          not. */
// // // //       qty: 1,
// // // //       /* This barcode's own stock quantity, straight off the barcodeLabel row
// // // //          the server just validated - what prints as "Closing: n" and caps the
// // // //          QTY stepper. Kept separate from `qty` above, which is the quantity
// // // //          being SOLD and is edited by the operator. */
// // // //       closing: Number(unit.availableQty || unit.qty) || 0,
// // // //       /* whole rupees - the paise are dropped, as everywhere on the till */
// // // //       rsp: Math.trunc(Number(unit.offerPrice || unit.rsp || 0)),
// // // //       discountPct: 0,
// // // //       image: unit.image || '',
// // // //       grcNo: unit.grcNo || '',
// // // //       salesPerson: canReadSalesPerson ? (salesPerson || '') : '',
// // // //       ...(canReadSalesPerson ? overrides : { ...overrides, salesPerson: '' }),
// // // //     };
// // // //     setItems((rows) => [{ ...product, isReturn: isExchange && !rows.some((r) => r.isReturn) }, ...rows]);
// // // //     setActiveRow(0);
// // // //     setSelectedProduct(product);
// // // //     setItemSuggestions([]);
// // // //     setCode('');
// // // //     setMsg('');

// // // //     /* Where the cursor goes next depends on what was scanned.

// // // //        BATCH  - one barcode stands for a whole lot, so the quantity is still
// // // //                 unknown: the cursor lands in that row's Qty box, which clears
// // // //                 itself ready to type.
// // // //        UNIQUE - one barcode is one piece, quantity already known: the cursor
// // // //                 goes straight back to the scan box for the next item.

// // // //        Requested through state rather than moved here directly. The row does
// // // //        not exist in the DOM until React has committed this update, and a
// // // //        requestAnimationFrame can fire before that commit - which is why the
// // // //        first attempt silently did nothing. The effect below runs after the
// // // //        commit, when the input is really there. */
// // // //     /* The jump into a BATCH row's Qty box is switched off (user,
// // // //        13-10-2026): every scan, batch or unique, hands the cursor back to the
// // // //        scan box. The cashier clicks the Qty box when a batch quantity needs
// // // //        changing. The 'qty' target is left in the effect above, unused. */
// // // //     setFocusAfterAdd('scan');
// // // //     beep('ok');
// // // //   }

// // // //   /* The suggestion list hands over a row from the barcode list, which is a
// // // //      display shape rather than a validated unit - so it goes back through the
// // // //      same scan path instead of being trusted. */
// // // //   function addBarcodeItem(barcodeHit) {
// // // //     return addScanned(barcodeHit.barcodeNo || barcodeHit.itemCode);
// // // //   }

// // // //   const loadHolds = useCallback(async () => {
// // // //     if (!business || !location) { setHolds([]); return; }
// // // //     try {
// // // //       const qs = new URLSearchParams({ business, location, finYear });
// // // //       const r = await fetch('/api/pos-hold?' + qs, { cache: 'no-store' });
// // // //       const d = await r.json();
// // // //       setHolds(d.rows || []);
// // // //     } catch { /* the badge is not worth an error banner */ }
// // // //   }, [business, location, finYear]);

// // // //   useEffect(() => { loadHolds(); }, [loadHolds]);

// // // //   /* "Last Bill" label beside Main Reports (user, 21-10-2026) - the newest
// // // //      bill number for this business / location / year. Saving a bill leaves
// // // //      for the receipt, so loading on scope change is enough. */
// // // //   const [lastBillNo, setLastBillNo] = useState('');
// // // //   useEffect(() => {
// // // //     if (!business) { setLastBillNo(''); return undefined; }
// // // //     let live = true;
// // // //     const qs = new URLSearchParams({ business, location: location || '', finYear });
// // // //     fetch('/api/sell-pos/last?' + qs, { cache: 'no-store' })
// // // //       .then((r) => r.json())
// // // //       .then((d) => { if (live) setLastBillNo(d.invoiceNo || ''); })
// // // //       .catch(() => { if (live) setLastBillNo(''); });
// // // //     return () => { live = false; };
// // // //   }, [business, location, finYear]);

// // // //   /* Park the current bill and clear the screen for the next customer. */
// // // //   async function holdBill() {
// // // //     if (!items.length) { setMsg('Add an item before holding the bill.'); beep('err'); return; }
// // // //     setHolding(true);
// // // //     try {
// // // //       const record = selectedCustomer || customerOptions.find((o) => o.value === customer)?.customer;
// // // //       const r = await fetch('/api/pos-hold', {
// // // //         method: 'POST',
// // // //         headers: { 'Content-Type': 'application/json' },
// // // //         body: JSON.stringify({
// // // //           business, location, finYear,
// // // //           data: {
// // // //             date: saleDate,
// // // //             customerId: canReadCustomer && customer !== 'walkin' ? customer : null,
// // // //             customerName: canReadCustomer ? (customerOptions.find((o) => o.value === customer)?.label || '') : '',
// // // //             customerContact: canReadCustomer ? (record?.billingMobile || '') : '',
// // // //             customerSnapshot: canReadCustomer && customer !== 'walkin' ? (record || null) : null,
// // // //             counterId: counter || null,
// // // //             billingType: payMode,
// // // //             exempted: 'NO',
// // // //             salesPerson: canReadSalesPerson ? salesPerson : '',
// // // //             items: canReadSalesPerson ? items : items.map(({ salesPerson: _sp, ...rest }) => rest),
// // // //             shipping: Number(shipping || 0),
// // // //             totalAmount: netAmount,
// // // //             totalQty: qty,
// // // //           },
// // // //         }),
// // // //       });
// // // //       const d = await r.json();
// // // //       if (!r.ok) { setMsg(d.error || 'Could not hold this bill'); beep('err'); return; }

// // // //       clearTill();
// // // //       await loadHolds();
// // // //       setMsg('Bill held at ' + d.holdNo + '. Resume it from Held.');
// // // //       beep('ok');
// // // //     } catch {
// // // //       setMsg('Could not hold this bill');
// // // //       beep('err');
// // // //     } finally {
// // // //       setHolding(false);
// // // //     }
// // // //   }

// // // //   /* Everything the Hold and Clear Screen paths both have to reset. Kept in one
// // // //      place so a new till field cannot be added to one and forgotten in the
// // // //      other - which is how a "cleared" screen keeps the last customer. */
// // // //   function clearTill() {
// // // //     setItems([]);
// // // //     scannedRef.current = [];
// // // //     setActiveRow(null);
// // // //     /* the next bill is a different bill, and may be a different customer */
// // // //     setRedeemPoints(0);
// // // //     setLoyalty(null);
// // // //     setSelectedProduct(null);
// // // //     setCustomer('walkin');
// // // //     setSelectedCustomer(null);
// // // //     setCounter('');
// // // //     setPayMode('Cash');
// // // //     setSalesPerson('');
// // // //     setShipping(0);
// // // //     setShippingDraft('');
// // // //     setLineDiscPct('');
// // // //     setLineDiscAmt('');
// // // //     setIsExchange(false);
// // // //     setExchangePick(null);
// // // //     setExchangeInvoiceId('');
// // // //     setExchangeParentNo('');
// // // //     setExchangeReturnId('');
// // // //     setExchangeReturnNo('');
// // // //     setExchangeReason('Exchange');
// // // //   }

// // // //   /* BILL IN PROGRESS SURVIVES A PAGE REFRESH (user, 22-10-2026). The lines
// // // //      and the picks around them are kept in this browser's localStorage, one
// // // //      copy per business / location / year, and put back when the till opens
// // // //      on that scope with an empty bill. The copy is dropped when the bill is
// // // //      emptied (Clear Screen, Hold, last line removed) and when it is saved,
// // // //      so a billed sale can never come back. Stock is re-checked by the server
// // // //      on save as always. */
// // // //   const draftKey = business && location ? `posTillDraft:${business}:${location}:${finYear}` : '';
// // // //   const draftLoadedRef = useRef('');      // the scope whose copy has been read
// // // //   const draftJustLoadedRef = useRef(false);
// // // //   useEffect(() => {
// // // //     if (editId || exchangeReturnParam) return;
// // // //     if (!draftKey || draftLoadedRef.current === draftKey) return;
// // // //     draftLoadedRef.current = draftKey;
// // // //     draftJustLoadedRef.current = true;
// // // //     if (items.length) return;
// // // //     try {
// // // //       const saved = JSON.parse(window.localStorage.getItem(draftKey) || 'null');
// // // //       if (!saved || !Array.isArray(saved.items) || !saved.items.length) return;
// // // //       setItems(canReadSalesPerson ? saved.items : saved.items.map(({ salesPerson: _sp, ...rest }) => rest));
// // // //       setActiveRow(null);
// // // //       setSalesPerson(canReadSalesPerson ? (saved.salesPerson || '') : '');
// // // //       setCounter(saved.counter || '');
// // // //       setPayMode(saved.payMode || 'Cash');
// // // //       setShipping(Number(saved.shipping || 0));
// // // //       setLineDiscPct(saved.lineDiscPct || '');
// // // //       setLineDiscAmt(saved.lineDiscAmt || '');
// // // //       setSelectedProduct(saved.selectedProduct || null);
// // // //       if (canReadCustomer && saved.customer && saved.customer !== 'walkin' && saved.customerOption) {
// // // //         setCustomerOptions((rows) => [saved.customerOption, ...rows.filter((r) => r.value !== saved.customerOption.value && r.value !== 'walkin')]);
// // // //         setCustomer(saved.customer);
// // // //         setSelectedCustomer(saved.selectedCustomer || null);
// // // //       }
// // // //     } catch { /* storage blocked or a bad copy - start empty */ }
// // // //     // eslint-disable-next-line react-hooks/exhaustive-deps
// // // //   }, [draftKey]);
// // // //   useEffect(() => {
// // // //     if (editId || exchangeReturnParam || isExchange || items.some((r) => r.isReturn)) return;
// // // //     if (!draftKey || draftLoadedRef.current !== draftKey) return;
// // // //     /* the render that read the copy still has the empty bill - skip it so
// // // //        the copy is not wiped before it lands */
// // // //     if (draftJustLoadedRef.current) { draftJustLoadedRef.current = false; return; }
// // // //     if (submittingRef.current) return;
// // // //     try {
// // // //       if (!items.length) { window.localStorage.removeItem(draftKey); return; }
// // // //       const customerOption = customer !== 'walkin' ? customerOptions.find((o) => o.value === customer) || null : null;
// // // //       window.localStorage.setItem(draftKey, JSON.stringify({
// // // //         items, salesPerson, counter, payMode, shipping, lineDiscPct, lineDiscAmt, selectedProduct,
// // // //         customer, selectedCustomer, customerOption: customerOption && { value: customerOption.value, label: customerOption.label, customer: customerOption.customer },
// // // //       }));
// // // //     } catch { /* storage full or blocked - the bill still works, it just won't survive a refresh */ }
// // // //   }, [draftKey, items, salesPerson, counter, payMode, shipping, lineDiscPct, lineDiscAmt, selectedProduct, customer, selectedCustomer, customerOptions]);

// // // //   /* Pull a parked bill back onto the screen. The hold is deleted as it is
// // // //      resumed, so the same one cannot be opened at two counters and billed
// // // //      twice. */
// // // //   async function resumeHold(id) {
// // // //     try {
// // // //       const r = await fetch('/api/pos-hold/' + id, { cache: 'no-store' });
// // // //       const d = await r.json();
// // // //       if (!r.ok || !d.doc) { setMsg('That held bill is no longer available'); beep('err'); return; }

// // // //       const h = d.doc;
// // // //       const resumedItems = Array.isArray(h.items) ? h.items : [];
// // // //       setItems(canReadSalesPerson ? resumedItems : resumedItems.map(({ salesPerson: _sp, ...rest }) => rest));
// // // //       setActiveRow(null);
// // // //       setRedeemPoints(0);
// // // //       setLoyalty(null);
// // // //       if (canReadCustomer && h.customerId) {
// // // //         const resumedId = String(h.customerId);
// // // //         const resumedSnap = h.customerSnapshot || null;
// // // //         const resumedLabel = h.customerName
// // // //           || (resumedSnap ? customerLabel(resumedSnap) : '')
// // // //           || resumedId;
// // // //         setCustomerOptions((rows) => [
// // // //           { value: resumedId, label: resumedLabel, customer: resumedSnap },
// // // //           ...rows.filter((row) => row.value !== resumedId && row.value !== 'walkin'),
// // // //         ]);
// // // //         setCustomer(resumedId);
// // // //         setSelectedCustomer(resumedSnap);
// // // //       } else {
// // // //         setCustomer('walkin');
// // // //         setSelectedCustomer(null);
// // // //       }
// // // //       setCounter(h.counterId ? String(h.counterId) : '');
// // // //       setPayMode(h.billingType || 'Cash');
// // // //       setSalesPerson(canReadSalesPerson ? (h.salesPerson || '') : '');
// // // //       setShipping(Number(h.shipping || 0));
// // // //       if (h.date) setSaleDate(String(h.date).slice(0, 10));

// // // //       await fetch('/api/pos-hold/' + id, { method: 'DELETE' });
// // // //       setShowHolds(false);
// // // //       await loadHolds();
// // // //       setMsg('');
// // // //       beep('ok');
// // // //     } catch {
// // // //       setMsg('Could not resume that bill');
// // // //       beep('err');
// // // //     }
// // // //   }

// // // //   async function discardHold(id) {
// // // //     if (!window.confirm('Discard this held bill?')) return;
// // // //     await fetch('/api/pos-hold/' + id, { method: 'DELETE' }).catch(() => {});
// // // //     await loadHolds();
// // // //   }

// // // //   function useExistingCustomer(existing) {
// // // //     if (!existing?._id) return;
// // // //     const id = String(existing._id);
// // // //     const option = { value: id, label: customerLabel(existing), customer: existing };
// // // //     setRedeemPoints(0);
// // // //     setLoyalty(null);
// // // //     setCustomerOptions([option, { value: 'walkin', label: 'Walk-in Customer' }]);
// // // //     setCustomer(id);
// // // //     setSelectedCustomer(existing);
// // // //     setCustomerSearch('');
// // // //     setCustomerFormError('');
// // // //     setExistingCustomerMatch(null);
// // // //     setShowCustomerForm(false);
// // // //     setMsg('');
// // // //   }

// // // //   async function saveCustomer(event) {
// // // //     event.preventDefault();
// // // //     setCustomerFormError('');
// // // //     setExistingCustomerMatch(null);
// // // //     if (!customerForm.typeId) {
// // // //       setCustomerFormError('Create a customer type in Customer Type master first.');
// // // //       return;
// // // //     }
// // // //     setSavingCustomer(true);

// // // //     const payload = customerForm.businessType === 'Registered'
// // // //       ? {
// // // //         ...customerForm,
// // // //         firstName: String(customerForm.firstName || '').trim()
// // // //           || String(customerForm.businessName || '').trim(),
// // // //         prefix: '',
// // // //         gender: '',
// // // //       }
// // // //       : { ...customerForm, gstNo: '', businessName: '' };
// // // //     /* A cashier's type is not theirs to choose - pin it to POS CUSTOMER even
// // // //        if the form state somehow carries another id. The server enforces the
// // // //        same rule, so this is belt-and-braces, not the only check. */
// // // //     /* the popup's Type box is editable for every role now - only an empty
// // // //        selection falls back to POS CUSTOMER for cashiers */

// // // //     try {
// // // //       const response = await fetch('/api/customer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ business, quick: true, data: payload }) });
// // // //       const data = await response.json();
// // // //       if (response.status === 409 && data.existingCustomer) {
// // // //         setExistingCustomerMatch(data.existingCustomer);
// // // //         setCustomerFormError(data.error || 'A customer with this mobile number already exists.');
// // // //         return;
// // // //       }
// // // //       if (!response.ok) throw new Error(data.errors ? Object.values(data.errors).join(', ') : data.error || 'Unable to save customer');
// // // //       const savedCustomer = { ...customerForm, contactId: data.customer?.contactId || '', _id: data.id, typeId: data.customer?.typeId || customerForm.typeId };
// // // //       const option = { value: data.id, label: customerLabel(savedCustomer), customer: savedCustomer };
// // // //       setRedeemPoints(0);
// // // //       setLoyalty(null);
// // // //       setCustomerOptions([option, { value: 'walkin', label: 'Walk-in Customer' }]);
// // // //       setCustomer(data.id);
// // // //       setSelectedCustomer(savedCustomer);
// // // //       setCustomerSearch('');
// // // //       setShowCustomerForm(false);
// // // //       setCustomerForm({ ...CUSTOMER_DEFAULTS, typeId: customerForm.typeId });
// // // //       setMsg('');
// // // //     } catch (error) { setCustomerFormError(error.message); } finally { setSavingCustomer(false); }
// // // //   }

// // // //   function closeCustomerForm() {
// // // //     setShowCustomerForm(false);
// // // //     setCustomerFormError('');
// // // //     setExistingCustomerMatch(null);
// // // //     setCustomerSearch('');
// // // //     setCustomer('walkin');
// // // //     setSelectedCustomer(null);
// // // //     setRedeemPoints(0);
// // // //     setLoyalty(null);
// // // //   }

// // // //   /* Opens a blank Add Customer form. Reached two ways: the "add" row the
// // // //      dropdown offers when a searched phone number matches nobody, and the +
// // // //      button next to the picker - the deployed till has both. Any digits already
// // // //      typed into the search box are carried into Mobile so they are not retyped. */
// // // //   function openCustomerForm() {
// // // //     if (!canCreateCustomer) return;
// // // //     setCustomerFormError('');
// // // //     setExistingCustomerMatch(null);
// // // //     setCustomer('walkin');
// // // //     setSelectedCustomer(null);
// // // //     setRedeemPoints(0);
// // // //     setLoyalty(null);
// // // //     setCustomerForm((current) => ({
// // // //       ...CUSTOMER_DEFAULTS,
// // // //       /* POS CUSTOMER is the default for every role; the operator may pick
// // // //          any other Customer contact type before saving */
// // // //       typeId: posTypeId || retailFirst(customerTypes) || current.typeId || '',
// // // //       billingMobile: customerSearch.trim(),
// // // //     }));
// // // //     setShowCustomerForm(true);
// // // //   }

// // // //   /* The type options load asynchronously. If the modal is already open when
// // // //      they arrive (or the role answer lands after it opened), a cashier's Type
// // // //      box is re-pinned to POS CUSTOMER rather than left on whatever it had. */
// // // //   useEffect(() => {
// // // //     /* fill an EMPTY type with POS CUSTOMER once the options arrive - never
// // // //        overwrite a type the operator already picked */
// // // //     if (!showCustomerForm || !posTypeId) return;
// // // //     setCustomerForm((current) => (
// // // //       current.typeId ? current : { ...current, typeId: posTypeId }
// // // //     ));
// // // //   }, [isCashier, showCustomerForm, posTypeId]);

// // // //   function selectCustomer(value) {
// // // //     const option = customerOptions.find((row) => row.value === value);
// // // //     if (option?.addCustomer) { openCustomerForm(); return; }
// // // //     setRedeemPoints(0);
// // // //     setLoyalty(null);
// // // //     if (!value || value === 'walkin') {
// // // //       setCustomer('walkin');
// // // //       setSelectedCustomer(null);
// // // //       setCustomerSearch('');
// // // //       return;
// // // //     }
// // // //     setCustomer(value);
// // // //     setSelectedCustomer(option?.customer || null);
// // // //     setCustomerSearch('');
// // // //   }

// // // //   /* A line added in exchange mode is stock coming back, so its money and its
// // // //      quantity both carry a minus. The row keeps a POSITIVE qty on screen - the
// // // //      cashier counts pieces, not signed pieces - and the sign is applied here,
// // // //      once, where every total is derived. */
// // // //   const rows = items.map((row) => {
// // // //     const sign = row.isReturn ? -1 : 1;
// // // //     const gross = Number(row.rsp || 0) * Number(row.qty || 0);
// // // //     return {
// // // //       ...row,
// // // //       discountAmount: round2(sign * gross * Number(row.discountPct || 0) / 100),
// // // //       lineTotal: round2(sign * gross * (1 - Number(row.discountPct || 0) / 100)),
// // // //     };
// // // //   });
// // // //   const qty = roundStepQty(rows.reduce((sum, row) => sum + (row.isReturn ? -1 : 1) * Number(row.qty || 0), 0), 2);
// // // //   /* The same total split into pieces and metres - 1 saree and 10.5 metres
// // // //      is not 11.5 of anything. A barcoded line carries its own uomType; any
// // // //      other line is read from its UOM text by uomTypeOf(), the app's one rule
// // // //      for "is this metres" (the POS list's Qty Sold card uses the same). */
// // // //   const qtyOf = (kind) => Math.round(rows.reduce((sum, row) => {
// // // //     const stored = String(row.uomType || '').trim().toUpperCase();
// // // //     const type = stored === 'PC' || stored === 'MTR' ? stored : uomTypeOf(row.uom);
// // // //     return type === kind ? sum + (row.isReturn ? -1 : 1) * Number(row.qty || 0) : sum;
// // // //   }, 0) * 100) / 100;
// // // //   const qtyPc = qtyOf('PC');
// // // //   const qtyMtr = qtyOf('MTR');
  
// // // //   // sagar


// // // //   // const billValue = rows.reduce((sum, row) => sum + row.lineTotal, 0);
// // // //   // const tax = exempted ? 0 : rows.reduce((sum, row) => sum + row.lineTotal * Number(row.gst || 0) / 100, 0);
// // // //   // /* Net amount = goods + tax + shipping. Every place that used to add
// // // //   //    `billValue + tax` now reads this, so the footer, the Total Payable bar,
// // // //   //    the payment dialog and the figure POSTed to the server cannot drift
// // // //   //    apart once a shipping charge is on the bill. */
// // // //   // const netAmount = billValue + tax + Number(shipping || 0);


















// // // // ///////new code without tax add on top of bill value
// // // //   const billValue = round2(rows.reduce((sum, row) => sum + row.lineTotal, 0));
// // // //   /* RSP is GST-inclusive, as on the deployed till: the customer pays the
// // // //      ticket price and the tax is backed OUT of it for the record, never added
// // // //      on top. 295 at 5% bills 295, of which 14.05 is tax and 280.95 taxable. */
// // // //   const tax = round2(rows.reduce((sum, row) => {
// // // //     const rate = Number(row.gst || 0);
// // // //     return sum + (row.lineTotal - row.lineTotal / (1 + rate / 100));
// // // //   }, 0));
// // // //   const taxableAmount = round2(billValue - tax);
// // // //   /* Final Net Amount rounds once to the nearest whole rupee (>= 0.50 up, < 0.50 down)
// // // //      without altering GST, taxable amount, discounts, or line totals. */
// // // //   const rawNetAmount = round2(billValue + Number(shipping || 0));
// // // //   const netAmount = roundRupee(rawNetAmount);




// // // //   /* ------------------------------------------------------------------
// // // //      LOYALTY POINTS.

// // // //      Three things, all of which stay at nothing unless the business has an
// // // //      active Loyalty Point master AND a named customer is on the bill: what
// // // //      they hold, how much of it this bill may take, and how many the cashier
// // // //      has chosen to spend.

// // // //      The server decides all of it again on save. This is the screen agreeing
// // // //      with the customer, not the authority on their balance - another counter
// // // //      may have spent the same points while this bill was being rung up, and
// // // //      that is refused there. See app/api/sell-pos/route.js.
// // // //      ------------------------------------------------------------------ */
// // // //   const [loyalty, setLoyalty] = useState(null);
// // // //   const [redeemPoints, setRedeemPoints] = useState(0);

// // // //   /* Clear any applied redemption immediately on business/customer switch so
// // // //      stale values from the previous customer can never leak while re-checking. */
// // // //   useEffect(() => {
// // // //     setRedeemPoints(0);
// // // //     setLoyalty(null);
// // // //   }, [business, customer]);

// // // //   useEffect(() => {
// // // //     if (!business || !canReadCustomer) { setLoyalty(null); return undefined; }

// // // //     let off = false;
// // // //     const qs = new URLSearchParams({
// // // //       business,
// // // //       customer: customer === 'walkin' ? '' : customer,
// // // //       amount: String(netAmount || 0),
// // // //     });
// // // //     if (saleDate) qs.set('date', saleDate);

// // // //     fetch('/api/loyalty?' + qs, { cache: 'no-store' })
// // // //       .then((r) => r.json())
// // // //       .then((d) => {
// // // //         if (off) return;
// // // //         setLoyalty(d && d.active ? d : null);
// // // //       })
// // // //       .catch(() => { if (!off) setLoyalty(null); });

// // // //     return () => { off = true; };
// // // //   }, [business, customer, netAmount, saleDate, canReadCustomer]);

// // // //   /* Eligible only when BOTH global loyalty is active AND the customer's
// // // //      Contact Type has loyaltyPointsApplicable enabled. */
// // // //   const loyaltyEligible = Boolean(
// // // //     canReadCustomer && loyalty && loyalty.active && loyalty.eligible === true && customer !== 'walkin'
// // // //   );

// // // //   /* A choice cannot outlive what allows it. Switching customer, emptying the
// // // //      bill or discounting it below the redemption minimum all change what may
// // // //      be spent, and a figure left over from the previous state would be refused
// // // //      on save with a message the cashier has no way to connect to what they
// // // //      did. Trimmed rather than cleared, so a smaller allowance keeps as much of
// // // //      the intent as it can. */
// // // //   const maxRedeem = loyaltyEligible ? Number(loyalty.allowedPoints || 0) : 0;
// // // //   useEffect(() => {
// // // //     if (!loyaltyEligible) {
// // // //       setRedeemPoints(0);
// // // //       return;
// // // //     }
// // // //     setRedeemPoints((current) => (current > maxRedeem ? maxRedeem : current));
// // // //   }, [loyaltyEligible, maxRedeem]);

// // // //   const redeemAmount = loyaltyEligible ? round2(redeemPoints * Number(loyalty.pointsToInr || 0)) : 0;
// // // //   /* what the customer actually hands over */
// // // //   const payableAfterPoints = round2(Math.max(0, netAmount - redeemAmount));

// // // //   /* WHAT THIS BILL WILL EARN - shown before it is rung up, so the cashier can
// // // //      answer "how many will I get" without guessing.

// // // //      Uses the unrounded Taxable Amount (less any redeemed loyalty amount so
// // // //      spending points does not earn more of them) and rounds ONLY the final
// // // //      loyalty points result to the nearest whole number (>= 0.50 up, < 0.50 down). */
// // // //   const earnPreview = (() => {
// // // //     const earnBase = Math.max(0, Number(taxableAmount || 0) - redeemAmount);
// // // //     if (!loyaltyEligible || earnBase <= 0) return 0;
// // // //     /* the six-field master: one point per every purchaseAmountForOnePoint
// // // //        rupees. The percentage arithmetic below only serves a config saved
// // // //        before that master and never re-saved. */
// // // //     if (loyalty.perAmountModel) {
// // // //       const per = Number(loyalty.purchaseAmountForOnePoint || 0);
// // // //       return per > 0 ? Math.round(earnBase / per + Number.EPSILON) : 0;
// // // //     }
// // // //     const pct = Number(loyalty.earningPercentage || 0);
// // // //     if (pct <= 0) return 0;
// // // //     const min = Number(loyalty.minPurchaseAmount || 0);
// // // //     if (min > 0 && earnBase < min) return 0;
// // // //     const cap = Number(loyalty.maxRewardPoint || 0);
// // // //     const points = Math.round((earnBase * pct) / 100 + Number.EPSILON);
// // // //     return Math.max(0, cap > 0 ? Math.min(points, cap) : points);
// // // //   })();

// // // //   const balanceAfterBill = loyaltyEligible
// // // //     ? Math.max(0, Number(loyalty.balance || 0) - redeemPoints + earnPreview)
// // // //     : 0;

// // // //   const timeStr = (() => {
// // // //     if (!now) return '';
// // // //     const hours24 = now.getHours();
// // // //     const minutes = String(now.getMinutes()).padStart(2, '0');
// // // //     const suffix = hours24 < 12 ? 'AM' : 'PM';
// // // //     const hours12 = hours24 % 12 || 12;
// // // //     return `${hours12}:${minutes} ${suffix}`;
// // // //   })();

// // // //   async function submitPayment(paymentData) {
// // // //     /* ONE SAVE PER BILL (user, 22-10-2026): a second Submit click while the
// // // //        first is still saving made a second invoice. The ref locks at once
// // // //        (state alone updates too late for a quick double click); it is let go
// // // //        only on an error - on success the till leaves for the receipt. */
// // // //     if (submittingRef.current) return;
// // // //     const hasReturnLines = items.some((row) => row.isReturn);
// // // //     if (!items.length || (!hasReturnLines && !exchangeReturnId && netAmount <= 0)) {
// // // //       setMsg('Add an item before submitting payment.');
// // // //       return;
// // // //     }
// // // //     /* the same mandatory check as openPay(), again on submit (user,
// // // //        21-10-2026). The popup closes so the message is seen. */
// // // //     if (payBlockMsg) { setShowMultiplePay(false); setMsg(payBlockMsg); beep('err'); return; }
// // // //     submittingRef.current = true;
// // // //     setSubmitting(true);
// // // //     try {
// // // //       const paid = paymentData.payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
// // // //       const customerRecord = canReadCustomer
// // // //         ? (selectedCustomer || customerOptions.find((option) => option.value === customer)?.customer)
// // // //         : null;
// // // //       const submitItems = canReadSalesPerson
// // // //         ? items
// // // //         : items.map(({ salesPerson: _sp, ...rest }) => rest);
// // // //       const response = await fetch(editId ? `/api/sell-pos/${editId}` : '/api/sell-pos', {
// // // //         method: editId ? 'PUT' : 'POST',
// // // //         headers: { 'Content-Type': 'application/json' },
// // // //         body: JSON.stringify({
// // // //           business, location, finYear,
// // // //           data: {
// // // //             date: saleDate, finYear,
// // // //             customerId: canReadCustomer && customer !== 'walkin' ? customer : null,
// // // //             customerContact: canReadCustomer ? (customerRecord?.billingMobile || '') : '',
// // // //             customerSnapshot: canReadCustomer && customer !== 'walkin' ? (customerRecord || null) : null,
// // // //             counterId: counter || null,
// // // //             billingType: payMode,
// // // //             exempted: 'NO',
// // // //             items: submitItems,
// // // //             payments: paymentData.payments,
// // // //             sellNote: paymentData.sellNote,
// // // //             staffNote: paymentData.staffNote,
// // // //             salesChannel: paymentData.salesChannel || '',
// // // //             shipping: Number(shipping || 0),
// // // //             totalAmount: netAmount,
// // // //             paid,
// // // //             exchangeInvoiceId: !editId && exchangeInvoiceId ? exchangeInvoiceId : undefined,
// // // //             exchangeReturnId: !editId && exchangeReturnId ? exchangeReturnId : undefined,
// // // //             exchangeReason: !editId && (isExchange || hasReturnLines) ? exchangeReason : undefined,
// // // //             /* the server re-reads the balance and the master and decides for itself; this is the request, not the ruling */
// // // //             loyaltyRedeemPoints: loyaltyEligible ? redeemPoints : 0,
// // // //             loyaltySchemeId: loyaltyEligible ? (loyalty?.schemeId || '') : '',
// // // //           },
// // // //         }),
// // // //       });
// // // //       const data = await response.json();
// // // //       if (!response.ok) throw new Error(data.error || 'Unable to save POS invoice');
// // // //       /* billed - the refresh copy of this bill must not come back */
// // // //       try { if (draftKey) window.localStorage.removeItem(draftKey); } catch { /* nothing kept */ }
// // // //       setShowMultiplePay(false);
// // // //       /* straight to the receipt, ready to print (user, 12-10-2026); its
// // // //          Close button returns to the POS list as before */
// // // //       router.push(data.id ? '/admin/transaction/sell/pos/print/' + data.id : '/admin/transaction/sell/pos');
// // // //     } catch (error) {
// // // //       submittingRef.current = false;
// // // //       setSubmitting(false);
// // // //       setMsg(error.message);
// // // //     }
// // // //   }

// // // //   return (
// // // //     <div className="pos-till fixed inset-0 z-50 flex flex-col overflow-auto bg-white">
// // // //       {/* TOP AREA (user, 21-10-2026): the scanned item's photo moved out of
// // // //           the header into its own column on the right, spanning the header
// // // //           and the date / customer row, so it can be shown bigger.
// // // //           (user, 27-10-2026) the three rows spread evenly down the photo's
// // // //           height, so there is no empty gap under the Cash row - layout only */}
// // // //       <div className="flex items-stretch"><div className="flex min-w-0 flex-1 flex-col justify-evenly pb-2">
// // // //       <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-[13.5px]">{/* The till fills the screen and has no sidebar, so without this the only
// // // //           way out is the browser's own Back. It goes to the POS list - the
// // // //           screen whose ADD button opens this one - and carries the scope so the
// // // //           list lands on the same business, location and year. */}<button type="button" aria-label="Back to POS list" title="Back to POS list" className="flex h-8 w-9 items-center justify-center rounded border border-line bg-white text-ink hover:bg-pillgrey" onClick={() => router.push(`/admin/transaction/sell/pos?business=${business || ''}&location=${location || ''}&finYear=${finYear || ''}`)}><Icon name="back" size={16} /></button><span className="text-inkmuted">Business:</span><select className="f-input w-64 disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" value={business} disabled={isCompanyLocked} onChange={(e) => changeBusiness(e.target.value)}><option value="">Select business</option>{businesses.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><span className="text-inkmuted">Location:</span><select className="f-input w-64 disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" value={location} onChange={(e) => changeLocation(e.target.value)} disabled={!business || isLocationLocked}><option value="">Select location</option>{locations.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><span className="flex items-center gap-1.5 whitespace-nowrap text-cell">{timeStr}</span>{/* calculator sits beside the clock */}<div className="relative"><button type="button" aria-label="Calculator" title="Calculator" className={'flex h-8 w-9 items-center justify-center rounded ' + (showCalc ? 'bg-[#dbe6f7] text-brand' : 'bg-brand text-white')} onClick={() => setShowCalc((v) => !v)}><Icon name="calculator" size={15} /></button>{showCalc && <Calculator onClose={() => setShowCalc(false)} />}</div>{canReadMasterStockReport && (/* Main Reports, in a tab of its own so the bill in progress stays put */<button type="button" title="Main Reports - Master Stock Report" className="flex h-8 items-center gap-1.5 rounded bg-brand px-2.5 text-[12.5px] font-semibold text-white hover:opacity-90" onClick={() => window.open('/admin/report/master-stock-report', '_blank')}><Icon name="chart" size={14} /> Main Reports</button>)}{/* last bill number (user, 21-10-2026) */}<span className="flex h-8 items-center rounded border border-line bg-[#f3f4f6] px-2.5 text-[12.5px] font-semibold text-ink" title="Last bill number">Last Bill:&nbsp;<span className="text-brand">{lastBillNo || '-'}</span></span><span className="flex-1" />{/* The four buttons that sat after the Calculator - refresh, register,
// // // //           ledger and a chevron - are gone. They carried no onClick at all, so
// // // //           every one of them was a dead control: it looked pressable and did
// // // //           nothing. The Calculator above is the only one of the five that was
// // // //           ever wired, and it stays. */}</div>
// // // //       <div className={'grid grid-cols-1 gap-2 px-4 ' + ((canReadSalesPerson && canReadCustomer) ? 'md:grid-cols-[1fr_1fr_0.85fr_0.7fr]' : (canReadSalesPerson || canReadCustomer) ? 'md:grid-cols-[1fr_1fr_0.7fr]' : 'md:grid-cols-[1fr_0.7fr]')}><input className="f-input" type="date" value={saleDate} onChange={(e) => setSaleDate(e.target.value)} />{canReadSalesPerson && <MultiSelect mode="single" options={salesPeople} value={salesPerson} placeholder="Sales Person" onChange={pickHeaderSalesPerson} />}{canReadCustomer && <div className="flex items-center gap-2"><div className="min-w-0 flex-1"><MultiSelect mode="single" options={customerOptions} value={customer} placeholder="Walk-in Customer / phone number" filterLocally={false} onSearch={setCustomerSearch} onChange={selectCustomer} /></div></div>}<input className="f-input" value={cashier} readOnly /></div>
// // // //       <div className="mt-2 grid grid-cols-1 items-center gap-2 px-4 md:grid-cols-[1fr_1.5fr_1fr_auto]"><select className="f-input" value={payMode} onChange={(e) => setPayMode(e.target.value)}>{PAYMENT_MODES.map((mode) => <option key={mode}>{mode}</option>)}</select><div className="relative"><input ref={scanRef} data-scan-target="" className="f-input" placeholder="Scan barcode, or type a product name / SKU" value={code} /* typed in CAPITALS (user, 26-10-2026) - the screen only showed capitals, the value stayed as typed */ onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => { if (['Enter', 'F9', 'Tab'].includes(e.key)) { e.preventDefault(); scan(); } }} />{scanBusy && <span className="absolute right-2 top-2 text-[11px] text-inkmuted">checking...</span>}{itemSuggestions.length > 0 && <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-auto rounded border border-line bg-white shadow-lg">{itemSuggestions.map((item) => <button type="button" key={item._id} className="flex w-full items-center gap-2 border-b border-line px-3 py-2 text-left text-[12px] hover:bg-[#f4f7fb]" onClick={() => addBarcodeItem(item)}><ProductImage src={item.productImageUrl} alt={item.itemId || item.itemCode} size={44} /><span className="min-w-0 flex-1"><b className="block truncate">{item.itemId || item.description || item.itemCode}</b><span className="text-inkmuted">{item.barcodeNo} · RSP {money(item.rsp)}{item.availableQty ? ' · ' + item.availableQty + ' ' + (item.uom || '') + ' avail' : ''}</span></span></button>)}</div>}</div><select className="f-input disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" value={counter} disabled={counterLocked} title={counterLocked ? 'Your assigned cash counter' : undefined} onChange={(e) => setCounter(e.target.value)}><option value="">Select Cash Counter</option>{counterChoices.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><div className="flex items-center gap-3 whitespace-nowrap"><button type="button" className="btn bg-danger px-2 py-1 text-white disabled:opacity-50" title={!canPosReturn ? 'Requires POS Return permission' : (editId ? 'Return or exchange items from this invoice' : 'Process a customer return against a previous bill')} disabled={permsReady && !canPosReturn} onClick={() => { if (!canPosReturn) { setMsg('You do not have permission to process POS returns.'); beep('err'); return; } if (editId) { setReturnModalExchangeHint(false); setShowReturnModal(true); return; } const activeCode = activeRow !== null ? (items[activeRow]?.barcodeNo || '') : ''; const qs = new URLSearchParams({ business: business || '', location: location || '', finYear: finYear || '' }); if (customer && customer !== 'walkin') qs.set('customer', customer); if (activeCode) qs.set('barcode', activeCode); const w = window.open(`/admin/transaction/sell/pos-return/add?${qs}`, '_blank'); if (w) { try { w.opener = null; } catch { /* cross-origin */ } } }}><Icon name="undo" size={13} /> Return / Refund</button><label className={'flex items-center gap-1 ' + (permsReady && !canPosReturn ? 'cursor-not-allowed opacity-50' : 'cursor-pointer')} title={!canPosReturn ? 'Requires POS Return permission' : (editId ? 'Return an item from this invoice and start a new exchange sale' : 'Take goods back against a previous bill')}><input type="checkbox" disabled={permsReady && !canPosReturn} checked={isExchange} onChange={(e) => { if (!canPosReturn) { setMsg('You do not have permission to process POS returns / exchanges.'); beep('err'); return; } if (editId) { setReturnModalExchangeHint(true); setShowReturnModal(true); return; } setIsExchange(e.target.checked); setExchangePick(null); setExchangeInvoiceId(''); setExchangeParentNo(''); setExchangeReturnId(''); setExchangeReturnNo(''); }} /> Exchange</label></div></div>
// // // //       </div>{selectedProduct && <div className="flex shrink-0 flex-col items-center justify-center gap-1 border-l border-line px-4 py-2"><ProductImage src={selectedProduct.image} alt={selectedProduct.name} size={170} width={300} onOpen={() => setPreviewImage({ src: selectedProduct.image, alt: selectedProduct.name })} /><span className="max-w-[300px] truncate text-[12px] font-semibold">{selectedProduct.barcode || selectedProduct.code}</span></div>}</div>
// // // //       {/* The customer summary strip that used to sit here - name, contact id,
// // // //           phone, Bills / Spent / Last, and an expandable purchase history - has
// // // //           been taken out at the counter's request. Picking a customer now only
// // // //           fills the picker above.

// // // //           CustomerProfilePanel itself is untouched and still used elsewhere;
// // // //           removing the render also stops the /api/customer/<id>/history call it
// // // //           made on every customer change, which is why the row used to sit on
// // // //           "Loading history..." for a moment. */}
// // // //       {previewImage && <div className={'fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-6' + (previewImage.hover ? ' pointer-events-none' : '')} onClick={() => setPreviewImage(null)}><div className="relative max-h-[70vh] max-w-2xl rounded bg-white p-2 shadow-2xl" onClick={(e) => e.stopPropagation()}>{!previewImage.hover && <button type="button" aria-label="Close image preview" className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white" onClick={() => setPreviewImage(null)}><Icon name="x" size={16} /></button>}<img src={previewImage.src} alt={previewImage.alt} className="max-h-[65vh] max-w-[60vw] object-contain" /></div></div>}
// // // //       {editId && (
// // // //         <div className="mx-4 mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-[#bfd7ff] bg-[#eef5ff] px-3 py-2 text-[12.5px] text-ink">
// // // //           <div>
// // // //             <b>Editing Invoice {editMeta?.invoiceNo || editId}</b>
// // // //             <span className="ml-2 text-inkmuted">Only prices, discounts &amp; notes save directly. Click <b>Return / Refund</b> or <b>Exchange</b> above to process product returns cleanly.</span>
// // // //             {editMeta?.returns?.length > 0 && (
// // // //               <span className="ml-2 font-medium text-[#92400e]">
// // // //                 · Returns: {editMeta.returns.map((r) => `${r.invoiceNo} (${money(r.refundAmount)})`).join(', ')}
// // // //               </span>
// // // //             )}
// // // //           </div>
// // // //           {canPosReturn && (
// // // //             <div className="flex items-center gap-2">
// // // //               <button type="button" className="btn h-7 bg-danger px-2 text-[12px] text-white" onClick={() => { setReturnModalExchangeHint(false); setShowReturnModal(true); }}>
// // // //                 <Icon name="undo" size={12} /> Process Return
// // // //               </button>
// // // //               <button type="button" className="btn h-7 bg-[#2563a9] px-2 text-[12px] text-white" onClick={() => { setReturnModalExchangeHint(true); setShowReturnModal(true); }}>
// // // //                 <Icon name="shuffle" size={12} /> Exchange Item
// // // //               </button>
// // // //             </div>
// // // //           )}
// // // //         </div>
// // // //       )}
// // // //       {!editId && (isExchange || exchangeReturnId) && (exchangeParentNo || exchangeReturnNo) && (
// // // //         <div className="mx-4 mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-[#fde68a] bg-[#fffbeb] px-3 py-2 text-[12.5px] text-[#92400e]">
// // // //           <div>
// // // //             <b>Exchange Mode</b>
// // // //             {exchangeParentNo && <span> · Returning from <b>{exchangeParentNo}</b></span>}
// // // //             {exchangeReturnNo && <span> · Credit Note <b>{exchangeReturnNo}</b></span>}
// // // //             <span className="ml-2">Scan new replacement products; saving creates a new linked exchange invoice without overwriting the original bill.</span>
// // // //           </div>
// // // //         </div>
// // // //       )}
// // // //       {msg && <div className="mx-4 mt-2 flash flash-err whitespace-pre-line">{msg}</div>}
// // // //       <div className="mt-3 flex-1 overflow-x-auto px-4"><table className="dt"><thead><tr>{['Sl. No.', 'Stock', 'Barcode', 'Print Description', 'Item Code', 'HSN', 'GST%', 'Qty', 'RSP Price', 'Disc %', 'Disc Amt', 'Net Amount', ...(canReadSalesPerson ? ['Sales Person'] : []), 'Image', ''].map((heading) => <th key={heading} className={'!whitespace-normal !leading-tight' + (heading === 'Sl. No.' ? ' !w-12 !px-1.5 !text-center' : '') + (heading === 'Print Description' ? ' !w-[250px]' : '') + (heading === 'Qty' ? ' !w-[180px]' : '')}>{heading}</th>)}</tr></thead><tbody>{rows.length === 0 ? <tr><td colSpan={canReadSalesPerson ? 15 : 14} className="dt-empty">No Items Added</td></tr> : rows.map((row, index) => <tr key={`${row.itemId}-${index}`} className={'cursor-pointer ' + (index === activeRow ? '!bg-[#ffe08a] outline outline-2 -outline-offset-2 outline-[#e0a800]' : '!bg-[#FFF3CD]')} onClick={() => { setSelectedProduct(row); setActiveRow(index); }}><td className={'!w-12 !px-1.5 !text-center'}>{index + 1}</td><td>{/* ONE STOCK COLUMN, two ticks. They were two columns headed Stock Issue and Stock Addition, which read as two unrelated settings when they are one question with two answers - and the pair is already exclusive, so ticking Add clears Issue. Nothing about that changed here; this is the same two checkboxes and the same handler under one heading. The click guard moves to the wrapper so it still covers both, and now the labels too - a label click must tick the box, not select the row behind it. */}<span className="flex items-center justify-center gap-3" onClick={(e) => e.stopPropagation()}><label className={'flex items-center gap-1 leading-none ' + (stockAdjustable(row) ? 'cursor-pointer' : 'cursor-not-allowed opacity-40')} title={!canAdjustStock ? 'Stock adjustment requires Adjust Stock permission' : (stockAdjustable(row) ? undefined : 'Stock - / + is for Fabrics and Plain Fabrics only')}><input type="checkbox" disabled={!stockAdjustable(row)} checked={!!row.stockIssue} onChange={(e) => setStockFlag(index, 'stockIssue', e.target.checked)} /> <span className="text-danger" title="Stock Issue" aria-label="Stock Issue"><Icon name="minus" size={14} stroke={2.5} /></span></label><label className={'flex items-center gap-1 leading-none ' + (stockAdjustable(row) ? 'cursor-pointer' : 'cursor-not-allowed opacity-40')} title={stockAdjustable(row) ? undefined : 'Stock - / + is for Fabrics and Plain Fabrics only'}><input type="checkbox" disabled={!stockAdjustable(row)} checked={!!row.stockAddition} onChange={(e) => setStockFlag(index, 'stockAddition', e.target.checked)} /> <span className="text-okgreen" title="Stock Addition" aria-label="Stock Addition"><Icon name="plus" size={14} stroke={2.5} /></span></label></span></td><td className={row.isReturn ? '!text-danger font-semibold' : undefined}>{row.barcode || row.barcodeNo || '-'}</td><td>{row.description || row.printDescription || row.name || '-'}</td><td>{row.itemCode || (row.code && row.code !== (row.description || row.printDescription || row.name || '') ? row.code : '') || '-'}</td><td>{row.hsn}</td><td>{gstPct(row.gst)}</td><td>{(() => { const cfg = posQtyConfig(row); const closing = row.closing; const known = closing !== undefined && closing !== null; const numQty = Number(row.qty || 0); const over = !row.isReturn && known && numQty > Number(closing); const atMin = numQty <= cfg.min; return (<div className="flex flex-col items-center gap-1" onClick={(e) => e.stopPropagation()}><div className="flex items-center justify-center gap-1"><button type="button" aria-label="Decrease quantity" title={atMin ? `Minimum quantity is ${cfg.min} ${cfg.unit}` : `Decrease by ${cfg.step} ${cfg.unit}`} className="inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded border border-[#dc2626] bg-[#dc2626] text-[15px] font-bold leading-none text-white transition-colors hover:border-[#b91c1c] hover:bg-[#b91c1c] active:bg-[#991b1b] focus:outline-none focus:ring-2 focus:ring-red-400 disabled:cursor-not-allowed disabled:border-[#f87171] disabled:bg-[#f87171] disabled:opacity-60" disabled={atMin} onClick={() => updateItem(index, 'qty', stepPosQty(row.qty, -1, row))}>−</button><input data-qty-row={index} className={'f-input w-16 text-center' + (over ? ' border-[#d97706] bg-[#fffbeb] font-semibold text-[#92400e]' : '')} /* MTR lines take decimals - 0.25, 0.50, 12.75; a text box with the decimal keypad, filtered below */ type={cfg.allowDecimal ? 'text' : 'number'} inputMode={cfg.allowDecimal ? 'decimal' : undefined} min={String(cfg.min)} step={String(cfg.step)} value={row.qty} onWheel={(e) => e.currentTarget.blur()} onFocus={(e) => e.target.select()} onBlur={() => { if (String(row.qty ?? '').trim() === '' || !(Number(row.qty) > 0)) updateItem(index, 'qty', fallbackPosQty(row)); }} /* Enter finishes the quantity and hands the cursor back to the scan box for the next barcode. A box left empty falls back to 1 so a line cannot bill at zero. */ onKeyDown={(e) => { if (e.key !== 'Enter') return; e.preventDefault(); if (String(row.qty ?? '').trim() === '' || !(Number(row.qty) > 0)) updateItem(index, 'qty', fallbackPosQty(row)); scanRef.current?.focus(); }} /* Manual entry allows any positive qty (including > closing ERP stock for physically verified stock) without negative values. */ onChange={(e) => { const v = e.target.value; if (cfg.allowDecimal) { if (/^\d*\.?\d{0,2}$/.test(v)) updateItem(index, 'qty', v.startsWith('.') ? '0' + v : v); return; } updateItem(index, 'qty', v === '' ? '' : (Number(v) < 1 ? 1 : v)); }} /><button type="button" aria-label="Increase quantity" title={`Increase by ${cfg.step} ${cfg.unit}`} className="inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded border border-[#16a34a] bg-[#16a34a] text-[15px] font-bold leading-none text-white transition-colors hover:border-[#15803d] hover:bg-[#15803d] active:bg-[#166534] focus:outline-none focus:ring-2 focus:ring-green-400" onClick={() => updateItem(index, 'qty', stepPosQty(row.qty, 1, row))}>+</button></div><span className="text-[11px] text-inkmuted">{known ? `Closing: ${closing} ` : ''}{cfg.unit}</span>{over && (<span role="status" className="max-w-[175px] rounded bg-[#fef3c7] px-1.5 py-0.5 text-center text-[10px] font-medium leading-tight text-[#92400e]">⚠ Billing quantity exceeds ERP closing stock. Please verify physical stock.</span>)}</div>); })()}</td><td><input className="f-input w-full min-w-0" type="number" min="0" step="1" value={row.rsp === '' ? '' : Math.trunc(Number(row.rsp || 0))} onWheel={(e) => e.currentTarget.blur()} /* whole rupees - anything after the point is dropped as it is typed */ onChange={(e) => { const v = e.target.value; updateItem(index, 'rsp', v === '' ? '' : Math.max(0, Math.trunc(Number(v)))); }} /></td><td><input className="f-input w-full min-w-0 disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="number" min="0" max="100" step="1" disabled={discountLocked} title={discountLocked ? 'Discount requires an authorized role' : undefined} value={row.discountPct === '' ? '' : Math.trunc(Number(row.discountPct || 0))} onWheel={(e) => e.currentTarget.blur()} /* a discount over 100% turns the line NEGATIVE - the bill then pays the customer. Clamped here as well as with max= because max only stops the spinner, not typing or pasting. */ onChange={(e) => { const v = e.target.value; updateItem(index, 'discountPct', v === '' ? '' : Math.min(100, Math.max(0, Math.trunc(Number(v))))); }} /></td><td>{money(row.discountAmount)}</td><td className={row.isReturn ? '!text-danger font-semibold' : undefined}>{money(row.lineTotal)}</td>{canReadSalesPerson && <td><select className="f-input min-w-35" value={row.salesPerson || ''} onChange={(e) => { updateItem(index, 'salesPerson', e.target.value); /* the row's pick shows at the top too (user, 21-10-2026) */ if (e.target.value) setSalesPerson(e.target.value); }}><option value="">Select...</option>{salesPeople.map((person) => <option key={person.value} value={person.value}>{person.label}</option>)}</select></td>}<td onMouseEnter={() => row.image && setPreviewImage({ src: row.image, alt: row.name, hover: true })} onMouseLeave={() => setPreviewImage((p) => (p && p.hover ? null : p))}><ProductImage src={row.image} alt={row.name} size={56} onOpen={() => { setSelectedProduct(row); setPreviewImage({ src: row.image, alt: row.name, hover: false }); }} /></td><td><button type="button" className="act-btn bg-danger" onClick={(e) => { e.stopPropagation(); setItems((current) => current.filter((_, itemIndex) => itemIndex !== index)); setActiveRow((a) => (a === null || a === index ? null : a > index ? a - 1 : a)); if (selectedProduct?.itemId === row.itemId) setSelectedProduct(null); }}><Icon name="x" size={12} /></button></td></tr>)}</tbody></table></div>
      
// // // //       <div className="border-t border-line px-4 pt-2">{/* TWO SIDES: the bill totals and the discount / shipping boxes on the LEFT, loyalty on the RIGHT */}<div className="flex flex-col gap-4 md:flex-row md:items-start"><div className="min-w-0 flex-1"><div className="grid grid-cols-2 gap-2 text-[13px] md:grid-cols-6"><div><div className="text-cell">Qty</div><div>{qty}{rows.length > 0 && <span className="ml-2 text-[12px] text-inkmuted">(Pcs {qtyPc} · Mtrs {qtyMtr})</span>}</div></div><div><div className="text-cell">Bill Value</div><div>{money(rows.reduce((sum, row) => sum + (row.isReturn ? -1 : 1) * Number(row.rsp || 0) * Number(row.qty || 0), 0))}</div></div><div><div className="text-cell">Total Discount</div><div>{money(rows.reduce((sum, row) => sum + row.discountAmount, 0))}</div></div><div><div className="text-cell">Sub Total</div><div>{money(billValue)}</div></div>
      
      
// // // //       {/* sagar */}
// // // //       {/* <div><div className="text-cell">Tax</div><div>{money(tax)}</div></div> */}
      
// // // //       {/* new code without tax add on top of bill value */}
// // // //       <div><div className="text-cell">Taxable Amt</div><div>{money(taxableAmount)}</div><div className="text-[11px] text-danger">Tax: {money(tax)} (inclusive)</div></div>
      
// // // //       <div><div className="text-cell">Net Amount</div><div className="font-bold text-danger">{money(netAmount)}</div></div></div><div className="mt-2 grid grid-cols-2 gap-2 text-[13px] md:grid-cols-6"><div><div className="text-cell">Line Wise Discount %</div><input className="f-input disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="number" min="0" max="100" step="0.01" disabled={discountLocked} title={discountLocked ? 'Discount requires an authorized role' : undefined} value={lineDiscPct} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => applyLineDiscountPct(e.target.value)} /></div><div><div className="text-cell">Line Wise Discount Amt</div><input className="f-input disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="number" min="0" step="0.01" disabled={discountLocked} title={discountLocked ? 'Discount requires an authorized role' : undefined} value={lineDiscAmt} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => applyLineDiscountAmt(e.target.value)} /></div><div className="flex items-center gap-2"><span className="text-cell">Shipping</span><button type="button" className="font-semibold text-brand underline" onClick={() => { setShippingDraft(String(shipping || 0)); setShowShipping(true); }}>( + ) {money(shipping)}</button></div></div></div><div className="shrink-0 md:w-[420px]">{/* LOYALTY, on the right-hand side of the footer, beside the bill
// // // //               totals rather than in a row beneath them.

// // // //               Renders only where loyalty is switched on for the business, so a
// // // //               till that has never configured it looks exactly as it did. */}
// // // //           {loyalty && canReadCustomer && (
// // // //             <div className="text-[12.5px] md:text-right">
// // // //               {customer === 'walkin' ? (
// // // //                 /* Nobody to credit. Said plainly rather than hidden, so the
// // // //                    cashier knows the points are there to be had if they name
// // // //                    the customer before taking the money. */
// // // //                 <span className="text-inkmuted">Select a customer to earn or redeem points.</span>
// // // //               ) : !loyaltyEligible ? (
// // // //                 <div className="inline-flex items-center gap-1.5 rounded-md border border-[#f8cfcc] bg-[#fdeeed] px-2.5 py-1 text-[12px] font-semibold text-[#c5302a]">
// // // //                   <Icon name="x" size={13} stroke={2.2} />
// // // //                   <span>{loyalty.reason || 'Loyalty Points Not Applicable for This Customer Type'}</span>
// // // //                 </div>
// // // //               ) : (
// // // //                 <>
// // // //                   <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-0.5">
// // // //                     <span className="text-inkmuted">
// // // //                       {loyalty.name} - Balance: <b className="text-ink">{loyalty.balance} pts</b>
// // // //                       {Number(loyalty.balanceValue || 0) > 0 && ' (' + money(loyalty.balanceValue) + ')'}
// // // //                     </span>
// // // //                     {/* available now vs pending - under "Redeem From Next
// // // //                         Day" today's earnings sit out of the redeemable figure
// // // //                         until the business's next day */}
// // // //                     {loyalty.redeemablePoints != null && Number(loyalty.redeemablePoints) !== Number(loyalty.balance) && (
// // // //                       <span className="text-inkmuted">
// // // //                         Redeemable: <b className="text-ink">{loyalty.redeemablePoints} pts</b>
// // // //                       </span>
// // // //                     )}
// // // //                     {Number(loyalty.todayLockedPoints || 0) > 0 && (
// // // //                       <span className="text-warnyellow">
// // // //                         {loyalty.todayLockedPoints} pts pending - available from tomorrow
// // // //                       </span>
// // // //                     )}
// // // //                     {earnPreview > 0 && (
// // // //                       <span className="text-okgreen">Earns {earnPreview} pts on this bill</span>
// // // //                     )}
// // // //                     {/* the sum spelled out, so the closing figure can be
// // // //                         checked rather than taken on trust */}
// // // //                     <span className="text-inkmuted">
// // // //                       After bill: {loyalty.balance}
// // // //                       {redeemPoints > 0 && ' - ' + redeemPoints}
// // // //                       {earnPreview > 0 && ' + ' + earnPreview}
// // // //                       {' = '}<b className="text-ink">{balanceAfterBill} pts</b>
// // // //                     </span>
// // // //                   </div>

// // // //                   <div className="mt-1 flex flex-wrap items-center justify-end gap-2">
// // // //                     {maxRedeem > 0 ? (
// // // //                       <>
// // // //                         <span className="text-cell">Redeem Pts</span>
// // // //                         <input
// // // //                           className="f-input h-7 w-20 py-0 text-center"
// // // //                           type="number"
// // // //                           min="0"
// // // //                           max={maxRedeem}
// // // //                           value={redeemPoints || ''}
// // // //                           onWheel={(e) => e.currentTarget.blur()}
// // // //                           /* clamped here as well as with max=, which only
// // // //                              limits the spinner - typing or pasting walks
// // // //                              straight past it */
// // // //                           onChange={(e) => {
// // // //                             const v = Math.floor(Number(e.target.value) || 0);
// // // //                             setRedeemPoints(Math.min(maxRedeem, Math.max(0, v)));
// // // //                           }}
// // // //                         />
// // // //                         {redeemAmount > 0 && (
// // // //                           <span className="font-semibold text-okgreen">- {money(redeemAmount)}</span>
// // // //                         )}
// // // //                         <span className="text-inkmuted">(max {maxRedeem})</span>
// // // //                         <button
// // // //                           type="button"
// // // //                           className="btn h-7 px-2 text-[12px]"
// // // //                           onClick={() => setRedeemPoints(maxRedeem)}
// // // //                         >
// // // //                           Use all
// // // //                         </button>
// // // //                       </>
// // // //                     ) : (
// // // //                       <span className="text-inkmuted">{loyalty.reason || 'Nothing to redeem on this bill.'}</span>
// // // //                     )}
// // // //                   </div>
// // // //                 </>
// // // //               )}
// // // //             </div>
// // // //           )}</div></div></div>
// // // //       <div className="mt-2 flex flex-wrap items-center gap-3 bg-[#eef1f7] px-4 py-3"><button type="button" className="btn bg-[#17a2b8] text-white disabled:opacity-50" disabled={holding} onClick={holdBill}><Icon name="register" size={14} /> {holding ? 'Holding...' : 'Hold'}</button><button type="button" className="btn bg-[#6b7280] text-white disabled:opacity-50" disabled={!holds.length} onClick={() => setShowHolds(true)}><Icon name="register" size={14} /> Held ({holds.length})</button><button type="button" className="btn bg-[#2563a9] text-white" onClick={openPay}><Icon name="register" size={14} /> Multiple Pay</button><span className="text-[15px] font-bold">Total Payable: <span className="text-okgreen">{money(payableAfterPoints)}</span>{redeemAmount > 0 && <span className="ml-2 text-[12px] font-normal text-inkmuted">(net {money(netAmount)} - loyalty {money(redeemAmount)})</span>}</span><button type="button" className="btn bg-[#f2a19b] text-white" onClick={clearTill}><Icon name="x" size={14} /> Clear Screen</button><span className="flex-1" /><button type="button" className="btn btn-primary" onClick={() => router.push('/admin/transaction/sell/pos')}>Recent Transactions</button></div>
// // // //       {showMultiplePay && <MultiplePayDialog totalItems={qty} /* WHAT IS LEFT TO COLLECT, not the value of the goods. Redeemed points are a payment the server adds on top of whatever is taken here (see app/api/sell-pos/route.js), so handing this the full figure would have the cashier collect 1000 in cash on a 1000 bill already part-settled by 300 points - and the customer would pay 1300. */ totalPayable={payableAfterPoints} initialPayments={editId ? (editMeta?.payments || []) : []} initialSellNote={editId ? (editMeta?.sellNote || '') : ''} initialStaffNote={editId ? (editMeta?.staffNote || '') : ''} initialSalesChannel={editId ? (editMeta?.salesChannel || '') : ''} onClose={() => setShowMultiplePay(false)} onSubmit={submitPayment} saving={submitting} />}

// // // //       {showReturnModal && editId && (
// // // //         <PosInvoiceReturnModal
// // // //           invoiceId={editId}
// // // //           business={business}
// // // //           location={location}
// // // //           finYear={finYear}
// // // //           initialBarcode={activeRow !== null ? (items[activeRow]?.barcodeNo || items[activeRow]?.barcode || '') : ''}
// // // //           startAsExchange={returnModalExchangeHint}
// // // //           onClose={() => setShowReturnModal(false)}
// // // //           onReturnCompleted={(result) => {
// // // //             reloadEditMeta(editId);
// // // //             setMsg(`Return processed: Credit Note ${result.invoiceNo} (${money(result.refundAmount)}). Stock restored.`);
// // // //           }}
// // // //           onStartExchange={({ invoice, selectedLines, reason }) => {
// // // //             setShowReturnModal(false);
// // // //             setEditMeta(null);
// // // //             setIsExchange(true);
// // // //             setExchangeInvoiceId(invoice._id);
// // // //             setExchangeParentNo(invoice.invoiceNo || '');
// // // //             setExchangeReturnId('');
// // // //             setExchangeReturnNo('');
// // // //             setExchangeReason(reason || 'Exchange');
// // // //             setSaleDate(new Date().toISOString().slice(0, 10));
// // // //             const nextReturnItems = selectedLines.map((l) => ({
// // // //               itemId: l.itemId || l.barcodeNo,
// // // //               barcodeNo: l.barcodeNo,
// // // //               barcode: l.barcodeNo,
// // // //               code: l.itemCode || '',
// // // //               itemCode: l.itemCode || '',
// // // //               name: l.itemName || l.description || l.itemCode || '',
// // // //               itemName: l.itemName || '',
// // // //               description: l.description || l.itemName || '',
// // // //               hsn: l.hsn || '',
// // // //               gst: Number(l.gst || 0),
// // // //               uom: l.uom || '',
// // // //               uomType: l.uomType || '',
// // // //               qty: Number(l.returnQty),
// // // //               closing: Number(l.availableQty ?? l.soldQty ?? l.returnQty),
// // // //               rsp: Number(l.rsp ?? l.rate ?? 0),
// // // //               rate: Number(l.rate ?? l.rsp ?? 0),
// // // //               discountPct: Number(l.discountPct || 0),
// // // //               salesPerson: canReadSalesPerson ? (l.salesPerson || salesPerson || '') : '',
// // // //               image: l.image || '',
// // // //               isReturn: true,
// // // //             }));
// // // //             scannedRef.current = [];
// // // //             setItems(nextReturnItems);
// // // //             setActiveRow(null);
// // // //             setSelectedProduct(nextReturnItems[0] || null);
// // // //             const qs = new URLSearchParams({
// // // //               business: business || '',
// // // //               location: location || '',
// // // //               finYear: finYear || '',
// // // //             });
// // // //             router.replace(`/admin/pos/add?${qs}`);
// // // //             setMsg(`Exchange started for ${invoice.invoiceNo}. Scan new replacement products and submit payment to save the new exchange invoice.`);
// // // //             scanRef.current?.focus();
// // // //           }}
// // // //         />
// // // //       )}

// // // //       {/* Add Shipping Charge. Save commits the draft onto the bill; closing or
// // // //           clicking the backdrop leaves the previous charge untouched. */}
// // // //       {/* Which past sale is this piece coming back from? Opened by scanning in
// // // //           exchange mode; picking a row runs the return scan against that sale. */}
// // // //       {exchangePick && (
// // // //         <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/40 p-4 pt-20" onClick={() => setExchangePick(null)}>
// // // //           <div className="w-full max-w-3xl rounded-lg bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
// // // //             <div className="flex items-center justify-between border-b border-line px-4 py-3">
// // // //               <h2 className="text-[15px] font-semibold">Recent sales of {exchangePick.code}</h2>
// // // //               <button type="button" aria-label="Close" className="flex h-7 w-7 items-center justify-center rounded-full bg-danger text-white" onClick={() => setExchangePick(null)}><Icon name="x" size={14} /></button>
// // // //             </div>
// // // //             <div className="max-h-[60vh] overflow-y-auto p-4">
// // // //               <table className="dt">
// // // //                 <thead><tr>{['', 'Invoice No', 'Date', 'Customer', 'Item', 'Qty', 'Amount'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
// // // //                 <tbody>
// // // //                   {exchangePick.rows.map((row) => (
// // // //                     <tr key={row._id}>
// // // //                       <td>
// // // //                         <button type="button" className="btn btn-primary px-2 py-1 disabled:opacity-50" disabled={exchangeBusy} onClick={() => takeExchangePick(row)}>
// // // //                           {exchangeBusy ? 'Working...' : 'Select'}
// // // //                         </button>
// // // //                       </td>
// // // //                       <td className="font-semibold">{row.invoiceNo || '-'}</td>
// // // //                       <td>{row.date ? new Date(row.date).toLocaleDateString('en-GB') : '-'}</td>
// // // //                       <td>{row.customerName}</td>
// // // //                       <td>{row.itemName || row.itemCode || '-'}</td>
// // // //                       <td>{row.qty}</td>
// // // //                       <td>{money(row.netAmount)}</td>
// // // //                     </tr>
// // // //                   ))}
// // // //                 </tbody>
// // // //               </table>
// // // //             </div>
// // // //           </div>
// // // //         </div>
// // // //       )}

// // // //       {showHolds && (
// // // //         <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/40 p-4 pt-20" onClick={() => setShowHolds(false)}>
// // // //           <div className="w-full max-w-3xl rounded-lg bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
// // // //             <div className="flex items-center justify-between border-b border-line px-4 py-3">
// // // //               <h2 className="text-[15px] font-semibold">Held Bills</h2>
// // // //               <button type="button" aria-label="Close" className="flex h-7 w-7 items-center justify-center rounded-full bg-danger text-white" onClick={() => setShowHolds(false)}><Icon name="x" size={14} /></button>
// // // //             </div>
// // // //             <div className="max-h-[60vh] overflow-y-auto p-4">
// // // //               <table className="dt">
// // // //                 <thead><tr>{['Held At', 'Customer', 'Items', 'Amount', 'Held By', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
// // // //                 <tbody>
// // // //                   {holds.length === 0
// // // //                     ? <tr><td colSpan="6" className="dt-empty">No held bills</td></tr>
// // // //                     : holds.map((h) => (
// // // //                       <tr key={h._id}>
// // // //                         <td>{h.holdNo}</td>
// // // //                         <td>{h.customerName || 'Walk-in Customer'}</td>
// // // //                         <td>{h.totalQty}</td>
// // // //                         <td>{money(h.totalAmount)}</td>
// // // //                         <td>{h.createdBy}</td>
// // // //                         <td>
// // // //                           <button type="button" className="btn btn-primary px-2 py-1" onClick={() => resumeHold(h._id)}>Resume</button>
// // // //                           <button type="button" className="act-btn ml-2 bg-danger" title="Discard" onClick={() => discardHold(h._id)}><Icon name="x" size={12} /></button>
// // // //                         </td>
// // // //                       </tr>
// // // //                     ))}
// // // //                 </tbody>
// // // //               </table>
// // // //             </div>
// // // //           </div>
// // // //         </div>
// // // //       )}

// // // //       {showShipping && (
// // // //         <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/40 p-4 pt-24" onClick={() => setShowShipping(false)}>
// // // //           <div className="w-full max-w-2xl rounded-lg bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
// // // //             <div className="flex items-center justify-between border-b border-line px-4 py-3">
// // // //               <h2 className="text-[15px] font-semibold">Add Shipping Charge</h2>
// // // //               <button type="button" aria-label="Close" className="flex h-7 w-7 items-center justify-center rounded-full bg-danger text-white" onClick={() => setShowShipping(false)}><Icon name="x" size={14} /></button>
// // // //             </div>
// // // //             <div className="flex items-center gap-2 p-4">
// // // //               <input
// // // //                 className="f-input flex-1"
// // // //                 type="number"
// // // //                 min="0"
// // // //                 step="0.01"
// // // //                 autoFocus
// // // //                 value={shippingDraft}
// // // //                 onWheel={(e) => e.currentTarget.blur()}
// // // //                 onChange={(e) => setShippingDraft(e.target.value)}
// // // //                 onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setShipping(Math.max(0, Number(shippingDraft || 0) || 0)); setShowShipping(false); } }}
// // // //               />
// // // //               <button type="button" className="btn btn-primary" onClick={() => { setShipping(Math.max(0, Number(shippingDraft || 0) || 0)); setShowShipping(false); }}>Save</button>
// // // //             </div>
// // // //           </div>
// // // //         </div>
// // // //       )}
// // // //       {showCustomerForm && canCreateCustomer && (
// // // //         <CustomerForm
// // // //           values={customerForm}
// // // //           setValues={setCustomerForm}
// // // //           typeOptions={customerTypes}
// // // //           typeLocked={false}
// // // //           onClose={closeCustomerForm}
// // // //           onSave={saveCustomer}
// // // //           saving={savingCustomer}
// // // //           error={customerFormError}
// // // //           existingMatch={existingCustomerMatch}
// // // //           onUseExisting={useExistingCustomer}
// // // //         />
// // // //       )}
// // // //     </div>
// // // //   );
// // // // }



// // // //sagar




// // // 'use client';

// // // import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
// // // import { useRouter, useSearchParams } from 'next/navigation';
// // // import Icon from '@/components/Icon';
// // // import Field from '@/components/Field';
// // // import MultiSelect from '@/components/MultiSelect';
// // // import ProductImage from '@/components/ProductImage';
// // // import { useScanner, useBarcodeLookup, useScanSound } from '@/components/useScanner';
// // // import { useOptions } from '@/components/useOptions';
// // // import { useScope } from '@/components/ScopeContext';
// // // import MultiplePayDialog from '@/components/MultiplePayDialog';
// // // import PosInvoiceReturnModal from '@/components/PosInvoiceReturnModal';
// // // import SupplierImportPanel from '@/components/SupplierImportPanel';
// // // import { uomTypeOf, posQtyConfig, stepPosQty, fallbackPosQty, roundStepQty } from '@/lib/barcodeUnits';
// // // import { round2, roundRupee } from '@/lib/posRounding';

// // // const PAYMENT_MODES = ['Cash', 'Credit', 'Export', 'COD'];
// // // /* Kept in step with the same list in components/MultiplePayDialog.jsx,
// // //    which is the one the dialog actually renders. */
// // // const MULTI_PAYMENT_METHODS = ['Cash', 'UPI/Card', 'Bank Deposit'];
// // // const CUSTOMER_DEFAULTS = {
// // //   typeId: '', businessType: 'Un-Registered', gstNo: '', businessName: '', shortName: '',
// // //   prefix: 'Mrs.', firstName: '', middleName: '', lastName: '', dob: '', gender: 'Female',
// // //   billingAddressLine1: '', billingAddressLine2: '',
// // //   /* the counter is in Bangalore, so that is the city nearly every walk-in customer gets.
// // //      Stored exactly as /api/cities returns it - the picker's value IS the city name,
// // //      and the list also holds 'Bangalore Urban' and 'Bangalore Rural', so the spelling has
// // //      to match the plain one or the box would open blank. State and Country stay empty,
// // //      exactly as they do when the city is picked by hand: only the Zip box fills those. */
// // //   billingCity: 'Bangalore', billingState: '',
// // //   billingCountry: '', billingDistrict: '', billingTaluk: '', billingZipCode: '',
// // //   billingMobile: '', billingAlternateContactNumber: '', billingLandline: '', billingFax: '',
// // //   billingEmail: '', billingEmail2: '', billingWebsiteUrl: '',
// // //   additionalDetails: '',
// // // };
// // // /* A title that states the customer's gender fills the Gender box for the
// // //    operator. Only the three that actually carry one are mapped: Dr., Prof.,
// // //    CA, Sr., Fr. and M/s. say nothing about gender (M/s. is a firm), so
// // //    choosing one of those leaves whatever the operator has already picked. */
// // // const GENDER_FOR_PREFIX = { 'Mr.': 'Male', 'Mrs.': 'Female', 'Ms.': 'Female' };

// // // /* The counter sells to walk-in shoppers far more often than to another
// // //    branch, so the Type box opens on Retail rather than on whichever type
// // //    happens to have been created first. Matched on the label because the ids
// // //    are per business; falls back to the old behaviour when no type is named
// // //    Retail. */
// // // const retailFirst = (types) => (
// // //   /* the stored "RETAIL" customer type displays as "E-COMM" (see
// // //      lib/contactTypeLabels.js) - match either spelling so the Type box still
// // //      opens on it */
// // //   (types.find((t) => /^\s*(retail|e-comm)\s*$/i.test(String(t.label || ''))) || types[0] || {}).value || ''
// // // );

// // // const money = (value) => {
// // //   const n = round2(value);
// // //   return Number.isInteger(n) ? String(n) : n.toFixed(2);
// // // };
// // // /* GST is a PERCENTAGE, not money, so it keeps a real fraction (2.5) and
// // //    loses only a pointless one (5, not 5.00) */
// // // const gstPct = (value) => String(Math.round(Number(value || 0) * 100) / 100);
// // // /* PCS or MTR for a bill line: its own uomType when the scan stored one,
// // //    otherwise read off the free-text UOM by uomTypeOf() */
// // // const unitLabel = (row) => {
// // //   const stored = String(row.uomType || '').trim().toUpperCase();
// // //   const kind = stored === 'PC' || stored === 'MTR' ? stored : uomTypeOf(row.uom);
// // //   return kind === 'MTR' ? 'MTR' : 'PCS';
// // // };
// // // const customerLabel = (customer) => {
// // //   const business = String(customer.businessName || '').trim();
// // //   const person = [customer.firstName, customer.middleName, customer.lastName]
// // //     .filter(Boolean).join(' ').trim();
// // //   /* A REGISTERED customer is saved with its business name in both places -
// // //      the master requires a first name and that dialog shows no Name box, so
// // //      the business name stands in for it. Joining the two blindly printed
// // //      "LABH FASHIONS LABH FASHIONS". Compared case-insensitively because the
// // //      app upper-cases what it displays but stores what was typed. */
// // //   const repeat = business && person.toLowerCase() === business.toLowerCase();
// // //   const name = [business, repeat ? '' : person].filter(Boolean).join(' ').trim();
// // //   return [name || 'Unnamed Customer', customer.billingMobile].filter(Boolean).join(' - ');
// // // };

// // // /* The read-only CustomerInfoPanel that used to live here has been replaced by
// // //    components/CustomerProfilePanel.jsx, which shows the same master fields on
// // //    its Details tab and adds the purchase and return history the counter
// // //    actually asks for. */

// // // /* Till calculator - the keypad popover the deployed POS has in its top bar.

// // //    Deliberately NOT eval(). The display is operator-typed text, and eval would
// // //    execute whatever ends up in it; this walks the tokens instead, so the worst a
// // //    malformed entry can do is show "Error". Two passes give * and / precedence
// // //    over + and -, which a plain left-to-right fold would get wrong (2+3*4=14,
// // //    not 20). */
// // // function calcEvaluate(expr) {
// // //   const tokens = String(expr).match(/(\d+\.?\d*|[+\-*/])/g);
// // //   if (!tokens || !tokens.length) return '';

// // //   const pass1 = [];
// // //   for (let i = 0; i < tokens.length; i += 1) {
// // //     const t = tokens[i];
// // //     if (t === '*' || t === '/') {
// // //       const left = Number(pass1.pop());
// // //       const right = Number(tokens[i + 1]);
// // //       i += 1;
// // //       pass1.push(t === '*' ? left * right : right === 0 ? NaN : left / right);
// // //     } else {
// // //       pass1.push(t);
// // //     }
// // //   }

// // //   let acc = Number(pass1[0]);
// // //   for (let i = 1; i < pass1.length; i += 2) {
// // //     const n = Number(pass1[i + 1]);
// // //     acc = pass1[i] === '+' ? acc + n : acc - n;
// // //   }
// // //   if (!Number.isFinite(acc)) return 'Error';
// // //   return String(Math.round(acc * 1e6) / 1e6);
// // // }

// // // const CALC_KEYS = [
// // //   ['C', '%', 'back', '/'],
// // //   ['7', '8', '9', '*'],
// // //   ['4', '5', '6', '-'],
// // //   ['1', '2', '3', '+'],
// // //   ['0', '.', '='],
// // // ];

// // // function Calculator({ onClose }) {
// // //   const [expr, setExpr] = useState('');

// // //   function press(key) {
// // //     if (key === 'C') { setExpr(''); return; }
// // //     if (key === 'back') { setExpr((e) => e.slice(0, -1)); return; }
// // //     if (key === '=') { setExpr((e) => calcEvaluate(e)); return; }
// // //     /* % reads as "of a hundred" on a till - 12% becomes 0.12 - rather than as
// // //        a remainder operator, which is what a cashier reaching for it means. */
// // //     if (key === '%') { setExpr((e) => (e ? String(Number(calcEvaluate(e)) / 100) : e)); return; }
// // //     setExpr((e) => e + key);
// // //   }

// // //   const keyClass = (key) => {
// // //     if (key === 'C') return 'bg-danger text-white';
// // //     if (key === '=') return 'col-span-2 bg-okgreen text-white';
// // //     if (['/', '*', '-', '+', '%', 'back'].includes(key)) return 'bg-[#6b7280] text-white';
// // //     return 'bg-pillgrey text-ink';
// // //   };

// // //   return (
// // //     <div className="absolute left-0 top-full z-[70] mt-1 w-64 rounded-lg border border-line bg-white p-3 shadow-pop" onClick={(e) => e.stopPropagation()}>
// // //       <div className="mb-2 flex items-center justify-between">
// // //         <span className="text-[13px] font-semibold">Calculator</span>
// // //         <button type="button" aria-label="Close" onClick={onClose}><Icon name="x" size={14} /></button>
// // //       </div>
// // //       <input
// // //         className="f-input mb-2 text-right text-[15px]"
// // //         value={expr}
// // //         onChange={(e) => setExpr(e.target.value.replace(/[^0-9.+\-*/]/g, ''))}
// // //         onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); press('='); } }}
// // //       />
// // //       <div className="grid grid-cols-4 gap-1.5">
// // //         {CALC_KEYS.flat().map((key) => (
// // //           <button
// // //             key={key}
// // //             type="button"
// // //             className={'h-9 rounded text-[14px] font-semibold ' + keyClass(key)}
// // //             onClick={() => press(key)}
// // //           >
// // //             {key === 'back' ? '⌫' : key}
// // //           </button>
// // //         ))}
// // //       </div>
// // //     </div>
// // //   );
// // // }

// // // /* The rest of the billing block, in the order the Customers page shows it.
// // //    City, Zip and Mobile are rendered separately above because they are not
// // //    plain text boxes - City is the searchable picker and Zip auto-fills the
// // //    address fields. */
// // // /* State, Country, District, Taluk and Fax are deliberately NOT here: the
// // //    counter does not type them, so the boxes only lengthened the dialog. Nor is
// // //    Landline, for the same reason.

// // //    They are hidden, not removed. Each one stays in CUSTOMER_DEFAULTS and is
// // //    still submitted, and the Zip Code box still fills state / country /
// // //    district / taluk from the pincode exactly as before - it just does it out
// // //    of sight now. The full Customer master screen still shows all of them, so
// // //    nothing is lost from a record created here. */
// // // const BILLING_ROWS = [
// // //   ['billingAddressLine1', 'Address Line 1'],
// // //   ['billingAddressLine2', 'Address Line 2'],
// // //   ['billingAlternateContactNumber', 'Alternate Contact'],
// // //   ['billingEmail', 'Email'],
// // //   ['billingEmail2', 'Email 2'],
// // //   ['billingWebsiteUrl', 'Website URL'],
// // // ];

// // // /* Names for the boxes the import can fill, used by the Excel preview table so
// // //    it can say "City" rather than "billingCity". Only the keys the panel is able
// // //    to produce need an entry. */
// // // const IMPORT_LABELS = {
// // //   gstNo: 'GST No', businessName: 'Business Name', shortName: 'Short Name',
// // //   businessType: 'Business Type', firstName: 'Name',
// // //   billingAddressLine1: 'Address Line 1', billingAddressLine2: 'Address Line 2',
// // //   billingCity: 'City', billingDistrict: 'District', billingState: 'State',
// // //   billingTaluk: 'Taluk', billingZipCode: 'Pin Code', billingCountry: 'Country',
// // //   billingMobile: 'Mobile', billingAlternateContactNumber: 'Alternate Contact',
// // //   billingLandline: 'Landline', billingFax: 'Fax',
// // //   billingEmail: 'Email', billingEmail2: 'Email 2', billingWebsiteUrl: 'Website URL',
// // // };

// // // /* The panel is written against the SUPPLIER form, which has boxes this dialog
// // //    does not, so what it hands back is translated before it is applied.

// // //    Two things have to happen, and both are about not writing a value the form
// // //    cannot show:

// // //    1. UNKNOWN KEYS ARE DROPPED. The panel fills pan, gstRegDate, gstType and
// // //       half a dozen other GST fields that only the supplier master holds. The
// // //       server would drop them anyway - QUICK_FIELDS in app/api/customer/route.js
// // //       is a whitelist - but leaving them in the form's state means the dialog is
// // //       carrying values it never shows and cannot save, which is how a field
// // //       quietly goes missing later.

// // //    2. BUSINESS TYPE IS RE-READ. The panel maps the portal's Constitution of
// // //       Business to the supplier dropdown's options - Proprietorship, LLP,
// // //       Private Limited and so on. THIS dialog offers two, Registered and
// // //       Un-Registered, so any of those would leave a required select showing
// // //       blank. A pasted GST result means the customer is registered by
// // //       definition, so that is what it is set to; without a GSTIN the operator's
// // //       own choice is left alone.

// // //    Everything else passes through untouched - the billing block lines up key
// // //    for key, including the four boxes this dialog hides but still submits. */
// // // const translateImport = (patch, blank) => {
// // //   const out = {};
// // //   Object.entries(patch).forEach(([key, value]) => {
// // //     if (!(key in blank)) return;
// // //     out[key] = value;
// // //   });
// // //   if (out.businessType !== undefined) {
// // //     delete out.businessType;
// // //   }
// // //   if (String(patch.gstNo || '').trim()) out.businessType = 'Registered';
// // //   return out;
// // // };

// // // function CustomerForm({
// // //   values, setValues, typeOptions, typeLocked = false, onClose, onSave, saving,
// // //   error = '', existingMatch = null, onUseExisting,
// // // }) {
// // //   const set = (key, value) => setValues((current) => ({ ...current, [key]: value }));
// // //   const text = (key, label, required) => (
// // //     <label className="f-label" key={key}>{label}
// // //       <input className="f-input" value={values[key] || ''} required={required}
// // //         onChange={(e) => set(key, e.target.value)} />
// // //     </label>
// // //   );

// // //   return (
// // //     <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/40 p-4">
// // //       <form className="my-4 w-full max-w-4xl rounded bg-white p-4 shadow-xl" onSubmit={onSave}>
// // //         <div className="mb-3 flex items-center justify-between border-b border-line pb-2">
// // //           <h2 className="text-[15px] font-semibold">Add Customer</h2>
// // //           <button type="button" aria-label="Close" onClick={onClose}><Icon name="x" size={18} /></button>
// // //         </div>

// // //         {error && (
// // //           <div className="flash flash-err mb-3 flex flex-wrap items-center justify-between gap-2">
// // //             <span>{error}</span>
// // //             {existingMatch && onUseExisting && (
// // //               <button
// // //                 type="button"
// // //                 className="btn btn-primary h-7 px-2.5 text-[12px]"
// // //                 onClick={() => onUseExisting(existingMatch)}
// // //               >
// // //                 Use Existing ({customerLabel(existingMatch)})
// // //               </button>
// // //             )}
// // //           </div>
// // //         )}

// // //         {/* SAME PANEL AS THE SUPPLIER FORM, not a copy of it - one GST parser
// // //             and one Excel reader, so a fix to either reaches both screens.

// // //             Every control inside it is type="button", which matters here in a
// // //             way it does not on the supplier page: this dialog IS a form, and a
// // //             bare button would submit the customer instead of opening the
// // //             importer. Its own modals sit at z-[80], above this dialog's
// // //             z-[60], so the paste box is not trapped behind it. */}
// // //         <SupplierImportPanel
// // //           subject="Customer"
// // //           data={values}
// // //           labels={IMPORT_LABELS}
// // //           onApply={(patch) => setValues((current) => ({
// // //             ...current,
// // //             ...translateImport(patch, CUSTOMER_DEFAULTS),
// // //           }))}
// // //         />

// // //         <div className="grid grid-cols-1 gap-x-4 gap-y-2 md:grid-cols-4">
// // //           <label className="f-label">Type *<select className="f-input" value={values.typeId} onChange={(e) => set('typeId', e.target.value)} required disabled={typeLocked}>
// // //             <option value="">Select...</option>{typeOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
// // //           </select></label>
// // //           <label className="f-label">Business Type *<select className="f-input" value={values.businessType} onChange={(e) => set('businessType', e.target.value)} required>
// // //             <option>Registered</option><option>Un-Registered</option>
// // //           </select></label>
// // //           {/* GST NO and BUSINESS NAME belong to a REGISTERED customer, so they
// // //               are shown only when Business Type says so. An un-registered
// // //               walk-in has neither, and two boxes that can never be filled are
// // //               two boxes in the way of a sale.

// // //               Their values are NOT cleared here. Switching the dropdown is one
// // //               click and easily a mis-click, and wiping an imported GSTIN and
// // //               business name on the way past would mean pasting the portal
// // //               result again; flipping back to Registered brings them straight
// // //               back. What must not happen is SAVING them against a customer
// // //               marked un-registered, and that is handled once at the point of
// // //               save - see saveCustomer. */}
// // //           {values.businessType === 'Registered' && text('gstNo', 'GST NO (ex: 22AAAAA0000A1Z5)')}
// // //           {values.businessType === 'Registered' && text('businessName', 'Business Name *', true)}
// // //           {/* Short Name is hidden, not removed - it stays in CUSTOMER_DEFAULTS
// // //               and is still submitted, and the full Customer master screen still
// // //               shows it. Same call as State / Country / District / Taluk / Fax
// // //               below: the counter does not type it. */}
// // //           {/* PREFIX and GENDER describe a PERSON. A registered customer is a
// // //               business, so both are put away when Business Type says so - and
// // //               dropped from what is saved, see saveCustomer. */}
// // //           {values.businessType !== 'Registered' && <label className="f-label">Prefix<select className="f-input" value={values.prefix} onChange={(e) => {
// // //             const next = e.target.value;
// // //             /* one setValues, not set() twice: two calls in the same handler
// // //                would each start from the same snapshot and the second would
// // //                drop the first. */
// // //             setValues((current) => ({
// // //               ...current,
// // //               prefix: next,
// // //               gender: GENDER_FOR_PREFIX[next] || current.gender,
// // //             }));
// // //           }}>
// // //             {/* <option>Mr.</option><option>Mrs.</option><option>Ms.</option><option>Dr.</option> */}
          
// // //             <option>Mr.</option>
// // //     <option>Mrs.</option>
// // //     <option>Ms.</option>
// // //     <option>Dr.</option>
// // //     <option>Prof.</option>
// // //     <option>CA</option>
// // //     <option>Sr.</option>
// // //     <option>Fr.</option>
// // //     <option>M/s.</option>
// // //           </select></label>}
// // //           {/* ONE NAME BOX, not three. The counter is told a name - "Sagar
// // //               Kumar" - and is not in a position to decide which part of it is a
// // //               middle name; three boxes made that guess the operator's problem
// // //               and slowed down a dialog that opens mid-sale.

// // //               Everything typed goes into firstName, and middleName / lastName
// // //               stay blank. Nothing downstream has to change for that: every
// // //               place that shows a customer's name joins the three parts with a
// // //               space and drops the empty ones - customerLabel above, the same
// // //               composition in the Customer master and on the invoice - so a
// // //               whole name in the first part reads back exactly as typed.

// // //               They are still declared in CUSTOMER_DEFAULTS and still submitted,
// // //               blank, because the Customer master screen keeps all three boxes
// // //               and a record saved here has to open there without gaps. */}
// // //           {/* NAME is who an UN-REGISTERED walk-in is. A registered customer is
// // //               identified by its business - LABH FASHIONS, not the person at the
// // //               counter - so the box is put away and Business Name above carries
// // //               the required star instead. Exactly one identity field is asked
// // //               for in either state, never none and never both. */}
// // //           {values.businessType !== 'Registered' && text('firstName', 'Name *', true)}
// // //           <label className="f-label">{/* a business was incorporated, not born - same field */}{values.businessType === 'Registered' ? 'Date of Incorporation' : 'DOB'}<input className="f-input" type="date" value={values.dob || ''} onChange={(e) => set('dob', e.target.value)} /></label>
// // //           {values.businessType !== 'Registered' && <label className="f-label">Gender<select className="f-input" value={values.gender || ''} onChange={(e) => set('gender', e.target.value)}>
// // //             <option value="">--Select Gender--</option><option>Male</option><option>Female</option><option>Other</option>
// // //           </select></label>}
// // //         </div>

// // //         <div className="form-section-title mt-4 border-t border-line pt-3">Billing Details</div>
// // //         <div className="grid grid-cols-1 gap-x-4 gap-y-2 md:grid-cols-4">
// // //           {/* City and Zip keep their own field types: City is the searchable
// // //               picker, and Zip auto-fills city / state / country / district /
// // //               taluk, which is why it is not just another text box. */}
// // //           <div><Field f={{ k: 'billingCity', label: 'City', type: 'city' }} value={values.billingCity} onChange={set} /></div>
// // //           <div><Field f={{ k: 'billingZipCode', label: 'Pin Code', type: 'zip', fill: { city: 'billingCity', state: 'billingState', country: 'billingCountry', district: 'billingDistrict', taluk: 'billingTaluk' } }} value={values.billingZipCode} onChange={set} /></div>
// // //           {text('billingMobile', 'Mobile *', true)}
// // //           {BILLING_ROWS.map(([key, label]) => text(key, label))}
// // //         </div>

// // //         {/* Same free-text notes field as the full Customer form, where it sits
// // //             below Shipping Details. This dialog has no shipping block, so it
// // //             goes at the end. */}
// // //         <div className="form-section-title mt-4 border-t border-line pt-3">Additional Details</div>
// // //         <label className="f-label block">
// // //           <textarea className="f-input f-textarea" value={values.additionalDetails || ''}
// // //             placeholder="Any additional details about this customer"
// // //             onChange={(e) => set('additionalDetails', e.target.value)} />
// // //         </label>

// // //         <div className="mt-4 flex justify-end gap-2">
// // //           <button type="button" className="btn" onClick={onClose}>Cancel</button>
// // //           <button className="btn btn-primary" disabled={saving}><Icon name="save" size={14} /> {saving ? 'Saving...' : 'Add Customer'}</button>
// // //         </div>
// // //       </form>
// // //     </div>
// // //   );
// // // }

// // // export default function PosTill() {
// // //   const router = useRouter();
// // //   const sp = useSearchParams();
// // //   const { can, permsReady, isCompanyLocked, isLocationLocked, user } = useScope();
// // //   /* Cashier accounts bill walk-in POS customers only: the Add Customer Type
// // //      box is locked on the POS CUSTOMER contact type, and POST /api/customer
// // //      refuses anything else from this role. */
// // //   const isCashier = user?.role === 'Cashier';
// // //   /* Cashiers bill at list price: the discount boxes stay VISIBLE but locked.
// // //      POST/PUT /api/sell-pos reject discount values from this role server-side
// // //      too, so the lock is presentation, not the enforcement. */
// // //   const discountLocked = isCashier;
// // //   const canReadSalesPerson = permsReady && can('/admin/staff-management/staff/salesperson', 'read');
// // //   /* Cashiers bill walk-in customers, so the customer picker and the Add
// // //      Customer dialog are part of the till for them even when the role has no
// // //      Customer-master permission - POST /api/customer still pins their type
// // //      to POS CUSTOMER server-side. */
// // //   const canReadCustomer = permsReady && (isCashier || can('/admin/contact/customer', 'read'));
// // //   const canCreateCustomer = canReadCustomer && (isCashier || can('/admin/contact/customer', 'create'));
// // //   const canReadMasterStockReport = permsReady && can('/admin/report/master-stock-report', 'read');
// // //   const canAdjustStock = permsReady && can('/admin/transaction/sell/pos', 'adjustStock');
// // //   const canPosReturn = permsReady && can('/admin/transaction/sell/pos-return', 'create');
// // //   const initialBusiness = sp.get('business') || '';
// // //   const initialLocation = sp.get('location') || '';
// // //   const finYear = sp.get('finYear') || '2026-2027';
// // //   const exchangeReturnParam = sp.get('exchangeReturn') || '';
// // //   /* ?invoice=<id> opens the till in EDIT mode for an existing POS bill -
// // //      the list page's Edit action links here. Loaded once below; saving goes
// // //      to PUT /api/sell-pos/<id> instead of creating a new invoice. */
// // //   const editId = sp.get('invoice') || '';
// // //   const [business, setBusiness] = useState(initialBusiness);
// // //   const [businesses, setBusinesses] = useState([]);
// // //   const [now, setNow] = useState(null);
// // //   const [saleDate, setSaleDate] = useState('');
// // //   const [locations, setLocations] = useState([]);
// // //   const [location, setLocation] = useState(initialLocation);
// // //   const [counters, setCounters] = useState([]);
// // //   const [counter, setCounter] = useState('');
// // //   /* Staff Management -> Sales Persons, via /api/options?ref=salesperson.
// // //      Fetched ONLY when the role holds Sales Person read permission. */
// // //   const { options: salesPeople } = useOptions(
// // //     'salesperson',
// // //     '',
// // //     canReadSalesPerson && Boolean(business),
// // //     { business, location },
// // //   );

// // //   const [salesPerson, setSalesPerson] = useState('');
// // //   const [payMode, setPayMode] = useState('Cash');
// // //   const [customerOptions, setCustomerOptions] = useState([{ value: 'walkin', label: 'Walk-in Customer' }]);
// // //   const [customer, setCustomer] = useState('walkin');
// // //   const [selectedCustomer, setSelectedCustomer] = useState(null);
// // //   const [customerSearch, setCustomerSearch] = useState('');
// // //   const [customerTypes, setCustomerTypes] = useState([]);
// // //   /* The POS CUSTOMER contact type, matched on its label the same way the
// // //      backend matches the stored name. Exact "POS CUSTOMER" wins over any
// // //      other type that merely starts with POS. */
// // //   const posCustomerType = useMemo(() => {
// // //     const exact = customerTypes.find((o) => /^\s*pos\s*customer\s*$/i.test(String(o.label || '')));
// // //     return exact || customerTypes.find((o) => /^\s*pos\b/i.test(String(o.label || ''))) || null;
// // //   }, [customerTypes]);
// // //   const posTypeId = posCustomerType?.value || '';
// // //   const [showCustomerForm, setShowCustomerForm] = useState(false);
// // //   const [customerForm, setCustomerForm] = useState(CUSTOMER_DEFAULTS);
// // //   const [savingCustomer, setSavingCustomer] = useState(false);
// // //   const [customerFormError, setCustomerFormError] = useState('');
// // //   const [existingCustomerMatches, setExistingCustomerMatches] = useState([]);
// // //   const [items, setItems] = useState([]);
// // //   /* The highlighted bill line, by index. Arrow Up / Down moves THAT line up
// // //      or down the bill - see the keyboard effect further down. Set by clicking
// // //      a row, and to the newest line (index 0) whenever one is added. */
// // //   const [activeRow, setActiveRow] = useState(null);
// // //   const [itemSuggestions, setItemSuggestions] = useState([]);

// // //   /* Line Wise Discount - the two footer boxes. Each applies ACROSS every line
// // //      on the bill rather than storing a bill-level figure, which is what the
// // //      "line wise" wording means: typing 10 here is the same as typing 10 into
// // //      the Disc % column of every row.

// // //      They are two ways of saying one thing, so setting either clears the other
// // //      - leaving both filled would leave the operator no way to tell which one
// // //      the lines actually took. */
// // //   /* Shipping is entered through the "Add Shipping Charge" dialog and adds
// // //      straight onto the net amount. Held as a committed value plus a draft so
// // //      closing the dialog cancels rather than half-applies. */
// // //   const [shipping, setShipping] = useState(0);
// // //   const [shippingDraft, setShippingDraft] = useState('');
// // //   const [showShipping, setShowShipping] = useState(false);
// // //   const [lineDiscPct, setLineDiscPct] = useState('');
// // //   const [lineDiscAmt, setLineDiscAmt] = useState('');

// // //   function applyLineDiscountPct(value) {
// // //     setLineDiscPct(value);
// // //     setLineDiscAmt('');
// // //     const pct = Math.max(0, Math.min(100, Number(value || 0) || 0));
// // //     setItems((rows) => rows.map((row) => ({ ...row, discountPct: pct })));
// // //   }

// // //   /* An absolute amount is stored as the percentage that produces it, because
// // //      every total on this screen is derived from discountPct (see `rows`). A
// // //      line with no value to discount takes 0 rather than dividing by zero. */
// // //   function applyLineDiscountAmt(value) {
// // //     setLineDiscAmt(value);
// // //     setLineDiscPct('');
// // //     const amount = Math.max(0, Number(value || 0) || 0);
// // //     setItems((rows) => rows.map((row) => {
// // //       const gross = Number(row.rsp || 0) * Number(row.qty || 0);
// // //       return { ...row, discountPct: gross > 0 ? Math.min(100, (amount / gross) * 100) : 0 };
// // //     }));
// // //   }
// // //   const [selectedProduct, setSelectedProduct] = useState(null);
// // //   const [previewImage, setPreviewImage] = useState(null);
// // //   const [showMultiplePay, setShowMultiplePay] = useState(false);
// // //   const [code, setCode] = useState('');
// // //   const [msg, setMsg] = useState('');
// // //   const [cashier, setCashier] = useState('');


// // //   /* Held bills. Parked server-side (models/PosHold.js) rather than in
// // //      localStorage so a hold survives a refresh or a crashed browser and can be
// // //      picked up at another till on the same counter. */
// // //   /* Exchange mode. Ticking it reveals the Invoice No box.

// // //      ONLY THE FIRST line added afterwards is the return - that is the piece the
// // //      customer is handing back against the invoice, so it is flagged isReturn,
// // //      prints red and counts against the bill. Everything scanned after it is the
// // //      replacement and behaves like a normal sale, so the net is
// // //      "new goods minus returned goods" - the difference the customer actually
// // //      pays. */
// // //   const [showCalc, setShowCalc] = useState(false);
// // //   const [isExchange, setIsExchange] = useState(false);
// // //   /* The sale being exchanged against is CHOSEN, not typed: the operator scans
// // //      the piece and picks which of its past sales it came from. */
// // //   const [exchangePick, setExchangePick] = useState(null);   // { code, rows }
// // //   const [exchangeBusy, setExchangeBusy] = useState(false);
// // //   const scanRef = useRef(null);
// // //   /* THE CASHIER'S OWN COUNTER (22-10-2026): set on Roles & Permissions ->
// // //      Add User. When it is one of this location's counters it is picked for
// // //      them and the dropdown is LOCKED on it - the cashier cannot change it
// // //      (user, 22-10-2026). No assignment, or a location where their counter
// // //      does not exist = the dropdown works as before. */
// // //   const [assignedCounter, setAssignedCounter] = useState('');
// // //   const counterChoices = counters;
// // //   const counterLocked = Boolean(assignedCounter) && counters.some((c) => c.value === assignedCounter);
// // //   useEffect(() => {
// // //     if (counterLocked && counter !== assignedCounter) setCounter(assignedCounter);
// // //   }, [counterLocked, assignedCounter, counter]);
// // //   /* a bill save in flight - see submitPayment (user, 22-10-2026) */
// // //   const submittingRef = useRef(false);
// // //   const [submitting, setSubmitting] = useState(false);
// // //   /* 'qty' | 'scan' | null - where the cursor should go once the row just
// // //      added has been rendered. Cleared as soon as it has been honoured. */
// // //   const [focusAfterAdd, setFocusAfterAdd] = useState(null);
// // //   const [editMeta, setEditMeta] = useState(null);
// // //   const [showReturnModal, setShowReturnModal] = useState(false);
// // //   const [returnModalExchangeHint, setReturnModalExchangeHint] = useState(false);
// // //   const [exchangeInvoiceId, setExchangeInvoiceId] = useState('');
// // //   const [exchangeParentNo, setExchangeParentNo] = useState('');
// // //   const [exchangeReturnId, setExchangeReturnId] = useState('');
// // //   const [exchangeReturnNo, setExchangeReturnNo] = useState('');
// // //   const [exchangeReason, setExchangeReason] = useState('Exchange');
// // //   const [holds, setHolds] = useState([]);
// // //   const [showHolds, setShowHolds] = useState(false);
// // //   const [holding, setHolding] = useState(false);

// // //   /* Scanner plumbing. intent SELL makes the server apply the till's rules -
// // //      in stock, at THIS location, not already sold. */
// // //   const beep = useScanSound();
// // //   /* Runs after the new row is on screen - see setFocusAfterAdd above. Rows are
// // //      newest-first, so the one just added is index 0. */
// // //   useEffect(() => {
// // //     if (!focusAfterAdd) return;
// // //     if (focusAfterAdd === 'qty') document.querySelector('[data-qty-row="0"]')?.focus();
// // //     else scanRef.current?.focus();
// // //     setFocusAfterAdd(null);
// // //   }, [focusAfterAdd, items]);

// // //   /* Ticking Exchange puts the cursor in the scan box - the next thing the
// // //      operator does is scan what is coming back. */
// // //   useEffect(() => { if (isExchange) scanRef.current?.focus(); }, [isExchange]);

// // //   /* A returned piece is SOLD, not in stock, so it cannot be scanned with the
// // //      till's SELL rules - that is what produced "already sold". The return leg
// // //      uses POS_RETURN, which requires the unit to be sold AND to have been sold
// // //      on this very invoice. */
// // //   const { lookup: lookupReturn } = useBarcodeLookup({
// // //     business, location, intent: 'POS_RETURN', invoiceId: exchangeInvoiceId,
// // //   });

// // //   const { lookup: lookupBarcode, busy: scanBusy } = useBarcodeLookup({
// // //     business, location, intent: 'SELL',
// // //   });

// // //   useEffect(() => {
// // //     const current = new Date();
// // //     setNow(current);
// // //     setSaleDate(current.toISOString().slice(0, 10));
// // //     const timer = setInterval(() => setNow(new Date()), 30000);
// // //     return () => clearInterval(timer);
// // //   }, []);

// // //   /* Things that do not depend on the chosen business. */
// // //   useEffect(() => {
// // //     const json = (url) => fetch(url).then((r) => r.json());
// // //     json('/api/auth/me').then((d) => {
// // //       setCashier(d.user ? `${d.user.name} (Cashier)` : '');
// // //       setAssignedCounter(d.user?.counterId || '');
// // //     }).catch(() => {});
// // //     json('/api/options?ref=business').then((d) => {
// // //       const options = d.options || [];
// // //       setBusinesses(options);
// // //       if (!business) setBusiness(options.find((option) => option.isDefault)?.value || options[0]?.value || '');
// // //     }).catch(() => {});
// // //   }, []);

// // //   /* Everything scoped to the chosen business.

// // //      Held until `business` is actually set. It used to fire on the first render
// // //      too, when business is still '' - and /api/options applies no business
// // //      filter for an empty value, so that call came back with EVERY location in
// // //      the database. Whichever of the two responses landed last won, which is why
// // //      the picker showed all locations until the page was reloaded.

// // //      `off` discards a response whose business is no longer the selected one, so
// // //      a slow reply for the previous branch cannot overwrite the current list. */
// // //   useEffect(() => {
// // //     if (!business) { setLocations([]); setCustomerTypes([]); return undefined; }

// // //     let off = false;
// // //     const json = (url) => fetch(url, { cache: 'no-store' }).then((r) => r.json());

// // //     json(`/api/options?ref=companylocations&business=${business}`).then((d) => {
// // //       if (off) return;
// // //       const options = d.options || [];
// // //       setLocations(options);
// // //       if (!location && options[0]) setLocation(options[0].value);
// // //     }).catch(() => {});

// // //     if (canReadCustomer) {
// // //       json(`/api/options?ref=contact-type-customer&business=${business}`)
// // //         .then((d) => { if (!off) setCustomerTypes(d?.options || []); })
// // //         .catch(() => {});
// // //     } else {
// // //       setCustomerTypes([]);
// // //     }

// // //     return () => { off = true; };
// // //   }, [business, canReadCustomer]);

// // //   /* EDIT MODE - load the stored bill into the till once. Stored items keep
// // //      the till's own row fields (the POST spread them through), so they map
// // //      straight back; barcodeNo/itemName/rate are the server's canonical
// // //      spellings and are aliased onto the names the grid reads. */
// // //   const editLoadedRef = useRef(false);
// // //   const reloadEditMeta = useCallback(async (id) => {
// // //     if (!id) return;
// // //     try {
// // //       const r = await fetch(`/api/sell-pos/${id}`, { cache: 'no-store' });
// // //       const d = await r.json();
// // //       if (!d?.doc) return;
// // //       const doc = d.doc;
// // //       setEditMeta({
// // //         invoiceNo: doc.invoiceNo || '',
// // //         payments: Array.isArray(doc.payments) ? doc.payments : [],
// // //         sellNote: doc.sellNote || '',
// // //         staffNote: doc.staffNote || '',
// // //         salesChannel: doc.salesChannel || '',
// // //         returns: Array.isArray(doc.returns) ? doc.returns : [],
// // //       });
// // //     } catch { /* ignore reload failure */ }
// // //   }, []);

// // //   useEffect(() => {
// // //     if (!editId || editLoadedRef.current) return;
// // //     editLoadedRef.current = true;
// // //     let off = false;
// // //     fetch(`/api/sell-pos/${editId}`, { cache: 'no-store' })
// // //       .then((r) => r.json())
// // //       .then((d) => {
// // //         if (off || !d?.doc) return;
// // //         const doc = d.doc;
// // //         setEditMeta({
// // //           invoiceNo: doc.invoiceNo || '',
// // //           payments: Array.isArray(doc.payments) ? doc.payments : [],
// // //           sellNote: doc.sellNote || '',
// // //           staffNote: doc.staffNote || '',
// // //           salesChannel: doc.salesChannel || '',
// // //           returns: Array.isArray(doc.returns) ? doc.returns : [],
// // //         });
// // //         setBusiness(String(doc.businessId || business));
// // //         setLocation(String(doc.locationId || location));
// // //         setSaleDate(doc.date ? String(doc.date).slice(0, 10) : saleDate);
// // //         setCounter(doc.counterId ? String(doc.counterId) : '');
// // //         setPayMode(doc.billingType || 'Cash');
// // //         setShipping(Number(doc.shipping || 0));
// // //         if (doc.customerId && doc.customerSnapshot) {
// // //           const cid = String(doc.customerId);
// // //           setCustomerOptions((opts) => [
// // //             { value: cid, label: customerLabel(doc.customerSnapshot), customer: doc.customerSnapshot },
// // //             ...opts.filter((o) => o.value !== cid && o.value !== 'walkin'),
// // //           ]);
// // //         }
// // //         setCustomer(doc.customerId ? String(doc.customerId) : 'walkin');
// // //         setSelectedCustomer(doc.customerSnapshot || null);
// // //         setCustomerSearch('');
// // //         const spId = String((doc.items || []).find((l) => l.salesPerson)?.salesPerson || '');
// // //         if (spId) setSalesPerson(spId);
// // //         setItems((doc.items || []).map((l) => ({
// // //           ...l,
// // //           barcode: l.barcode || l.barcodeNo || '',
// // //           name: l.name || l.itemName || '',
// // //           rsp: l.rsp ?? l.rate ?? '',
// // //         })));
// // //       })
// // //       .catch(() => {});
// // //     return () => { off = true; };
// // //     // eslint-disable-next-line react-hooks/exhaustive-deps
// // //   }, [editId]);

// // //   /* Load an existing PosReturn credit note onto a fresh exchange bill when
// // //      opened via /admin/pos/add?exchangeReturn=<posReturnId>. */
// // //   const exchangeReturnLoadedRef = useRef('');
// // //   useEffect(() => {
// // //     if (editId || !exchangeReturnParam || exchangeReturnLoadedRef.current === exchangeReturnParam) return;
// // //     exchangeReturnLoadedRef.current = exchangeReturnParam;
// // //     let off = false;
// // //     fetch(`/api/sell-pos-return/${exchangeReturnParam}`, { cache: 'no-store' })
// // //       .then((r) => r.json())
// // //       .then((d) => {
// // //         if (off || !d?.doc) return;
// // //         const ret = d.doc;
// // //         if (ret.exchangeInvoiceId) {
// // //           setMsg(`Credit note ${ret.invoiceNo || ''} was already used on exchange invoice ${ret.exchangeInvoiceNo || ''}.`);
// // //           return;
// // //         }
// // //         if (ret.businessId) setBusiness(String(ret.businessId));
// // //         if (ret.locationId) setLocation(String(ret.locationId));
// // //         if (ret.customerId) setCustomer(String(ret.customerId));
// // //         setIsExchange(true);
// // //         setExchangeReturnId(String(ret._id));
// // //         setExchangeReturnNo(ret.invoiceNo || '');
// // //         setExchangeInvoiceId(ret.parentInvoiceId ? String(ret.parentInvoiceId) : '');
// // //         setExchangeParentNo(ret.parentInvoice || '');
// // //         setExchangeReason(ret.reason || 'Exchange');
// // //         setItems((ret.items || []).map((l) => ({
// // //           itemId: l.originalItemId || l.barcodeNo,
// // //           barcodeNo: l.barcodeNo || '',
// // //           barcode: l.barcodeNo || '',
// // //           code: l.itemCode || l.code || '',
// // //           itemCode: l.itemCode || l.code || '',
// // //           name: l.itemName || l.description || l.itemCode || '',
// // //           itemName: l.itemName || '',
// // //           description: l.description || l.itemName || '',
// // //           hsn: l.hsn || '',
// // //           gst: Number(l.gst || 0),
// // //           uom: l.uom || '',
// // //           uomType: l.uomType || '',
// // //           qty: Number(l.qty || 1),
// // //           closing: Number(l.qty || 1),
// // //           rsp: Number(l.rsp ?? l.rate ?? 0),
// // //           rate: Number(l.rate ?? l.rsp ?? 0),
// // //           discountPct: Number(l.discountPct || 0),
// // //           salesPerson: l.salesPerson ? String(l.salesPerson) : '',
// // //           image: l.image || '',
// // //           isReturn: true,
// // //           creditLocked: true,
// // //         })));
// // //         setMsg(`Exchange credit note ${ret.invoiceNo || ''} loaded. Scan new replacement items to complete exchange.`);
// // //       })
// // //       .catch(() => {});
// // //     return () => { off = true; };
// // //   }, [editId, exchangeReturnParam]);

// // //   function changeBusiness(value) {
// // //     setBusiness(value);
// // //     setLocation('');
// // //     /* the sales person picked belongs to the previous business */
// // //     setSalesPerson('');
// // //     setCustomer('walkin');
// // //     setSelectedCustomer(null);
// // //     setCustomerSearch('');
// // //     setCustomerOptions([{ value: 'walkin', label: 'Walk-in Customer' }]);
// // //     setRedeemPoints(0);
// // //     setLoyalty(null);
// // //   }

// // //   useEffect(() => {
// // //     fetch(`/api/pos-counter?perPage=200&business=${business}&location=${location}`).then((r) => r.json()).then((d) => setCounters((d.rows || [])
// // //       /* the master offers Active / Inactive; retiring a counter should take
// // //          it off the till, not just out of the master list */
// // //       .filter((r) => String(r.status || 'Active').toLowerCase() !== 'inactive')
// // //       .map((r) => ({ value: String(r._id), label: r.counterName })))).catch(() => {});
// // //   }, [business, location]);

// // //   useEffect(() => {
// // //     if (!permsReady) return;
// // //     if (!canReadCustomer) {
// // //       setCustomer('walkin');
// // //       setSelectedCustomer(null);
// // //       setCustomerSearch('');
// // //       setCustomerTypes([]);
// // //       setShowCustomerForm(false);
// // //       setCustomerOptions([{ value: 'walkin', label: 'Walk-in Customer' }]);
// // //     }
// // //     if (!canReadSalesPerson) {
// // //       setSalesPerson('');
// // //       setItems((rows) => (rows.some((r) => r.salesPerson) ? rows.map((r) => (r.salesPerson ? { ...r, salesPerson: '' } : r)) : rows));
// // //     }
// // //   }, [permsReady, canReadCustomer, canReadSalesPerson]);

// // //   useEffect(() => {
// // //     if (!canReadCustomer) {
// // //       setCustomerOptions([{ value: 'walkin', label: 'Walk-in Customer' }]);
// // //       return undefined;
// // //     }
// // //     const selectedOption = customer && customer !== 'walkin' && selectedCustomer
// // //       ? { value: customer, label: customerLabel(selectedCustomer), customer: selectedCustomer }
// // //       : null;
// // //     const baseOptions = selectedOption
// // //       ? [selectedOption, { value: 'walkin', label: 'Walk-in Customer' }]
// // //       : [{ value: 'walkin', label: 'Walk-in Customer' }];

// // //     const query = customerSearch.trim();
// // //     if (!query || !business) {
// // //       setCustomerOptions(baseOptions);
// // //       return undefined;
// // //     }

// // //     let off = false;
// // //     const timer = setTimeout(() => {
// // //       fetch(`/api/customer?perPage=30&business=${business}&search=${encodeURIComponent(query)}`)
// // //         .then((r) => r.json())
// // //         .then((d) => {
// // //           if (off) return;
// // //           const rows = d.rows || [];
// // //           if (rows.length) {
// // //             const matched = rows.map((r) => ({ value: String(r._id), label: customerLabel(r), customer: r }));
// // //             setCustomerOptions(
// // //               matched.some((m) => m.value === 'walkin')
// // //                 ? matched
// // //                 : [...matched, { value: 'walkin', label: 'Walk-in Customer' }]
// // //             );
// // //           } else {
// // //             setCustomerOptions([
// // //               ...(canCreateCustomer ? [{ value: 'add-customer', label: 'Add Customer', addCustomer: true }] : []),
// // //               { value: 'walkin', label: 'Walk-in Customer' },
// // //             ]);
// // //           }
// // //         })
// // //         .catch(() => {});
// // //     }, 250);

// // //     return () => { off = true; clearTimeout(timer); };
// // //   }, [business, customerSearch, customer, selectedCustomer, canReadCustomer, canCreateCustomer]);

// // //   /* Item suggestions for the scan box.

// // //      THE CLEANUP HAS TO CANCEL THE ANSWER, NOT JUST THE TIMER. Clearing the
// // //      timeout alone left a request that had already gone out still running, and
// // //      its `.then` fired after the box had been emptied - so scanning an item
// // //      added the line, cleared the box, and then the dropdown reopened over an
// // //      empty search with the previous query's results still in it. `off` is
// // //      checked before every setState, which is the same guard the business /
// // //      location effect above uses. */
// // //   useEffect(() => {
// // //     const query = code.trim();
// // //     if (!query || !business || !location) { setItemSuggestions([]); return undefined; }

// // //     let off = false;
// // //     const timer = setTimeout(() => {
// // //       fetch(`/api/inventory-barcode-list?perPage=10&groupBy=barcode&business=${business}&location=${location}&search=${encodeURIComponent(query)}`)
// // //         .then((r) => r.json())
// // //         .then((d) => { if (!off) setItemSuggestions(d.rows || []); })
// // //         .catch(() => { if (!off) setItemSuggestions([]); });
// // //     }, 250);

// // //     return () => { off = true; clearTimeout(timer); };
// // //   }, [business, location, code]);

// // //   function updateItem(index, key, value) {
// // //     setItems((rows) => rows.map((row, i) => {
// // //       if (i !== index) return row;
// // //       if (row.creditLocked && (key === 'qty' || key === 'rsp' || key === 'discountPct')) return row;
// // //       return { ...row, [key]: value };
// // //     }));
// // //   }

// // //   /* STOCK ISSUE and STOCK ADDITION are opposite directions of the same
// // //      adjustment, so a line can be one or the other but never both.

// // //      Ticking one CLEARS the other rather than refusing the click: an operator
// // //      who ticks Addition on a line already marked Issue is correcting the
// // //      direction, not making a mistake to be told about, and a checkbox that
// // //      silently does nothing is worse than one that moves.

// // //      Both unticked stays valid, and is the ordinary case - a line that is
// // //      simply being sold adjusts no stock in either direction.

// // //      Enforced here rather than at the server, which files ONE ADJUSTMENT PER
// // //      FLAG (see registerEntry in app/api/sell-pos/route.js). A line carrying
// // //      both produced a Subtraction and an Addition of the same quantity: they
// // //      cancel out, so the stock is right, but the Stock Adjustment screen is
// // //      left holding two documents that together describe nothing. The server
// // //      still reads the two flags independently, so a bill saved before this
// // //      change is unaffected.

// // //      Only FABRICS and PLAIN FABRICS lines may take a Stock - / + (user,
// // //      30-10-2026); the boxes are disabled on every other line. AND the user
// // //      must have the adjustStock permission for POS. */
// // //   /* STOCK − / + QUANTITY BUTTONS (user, 07-12-2026): each press moves the
// // //      line quantity by 0.25. When a CASHIER presses them, Admin / Super Admin
// // //      get an alert in the top-bar bell. Presses on one line are batched - one
// // //      alert ~2.5s after the last press, carrying the quantity before and after -
// // //      so five quick presses make one notification, not five. The server records
// // //      only for the Cashier role (read from the session), so this check is just
// // //      to save a request. */
// // //   const stockPressRef = useRef({});
// // //   function reportStockPress(row, qtyBefore, qtyAfter) {
// // //     if (!isCashier || !business) return;
// // //     const key = String(row.barcodeNo || row.barcode || row.itemId || '');
// // //     const pending = stockPressRef.current[key] || { qtyBefore: Number(qtyBefore) || 0, presses: 0 };
// // //     clearTimeout(pending.timer);
// // //     pending.presses += 1;
// // //     pending.qtyAfter = Number(qtyAfter) || 0;
// // //     pending.timer = setTimeout(() => {
// // //       delete stockPressRef.current[key];
// // //       const change = roundStepQty(pending.qtyAfter - pending.qtyBefore, 2);
// // //       if (!change) return;
// // //       fetch('/api/notifications/pos-stock', {
// // //         method: 'POST',
// // //         headers: { 'Content-Type': 'application/json' },
// // //         body: JSON.stringify({
// // //           business, location, finYear,
// // //           barcode: row.barcodeNo || row.barcode || '',
// // //           itemCode: row.itemCode || '',
// // //           description: row.description || row.printDescription || row.name || '',
// // //           unit: posQtyConfig(row).unit,
// // //           qtyBefore: pending.qtyBefore, qtyAfter: pending.qtyAfter, change, presses: pending.presses,
// // //         }),
// // //       }).catch(() => { /* an alert that fails to send must never block billing */ });
// // //     }, 2500);
// // //     stockPressRef.current[key] = pending;
// // //   }

// // //   const stockAdjustable = (row) => canAdjustStock && ['FABRICS', 'PLAIN FABRICS']
// // //     .includes(String((row && row.groupName) || '').trim().toUpperCase());
// // //   function setStockFlag(index, key, checked) {
// // //     const other = key === 'stockIssue' ? 'stockAddition' : 'stockIssue';
// // //     setItems((rows) => rows.map((row, i) => (
// // //       i === index && stockAdjustable(row)
// // //         ? { ...row, [key]: checked, [other]: checked ? false : row[other] }
// // //         : row
// // //     )));
// // //   }

// // //   /* ==================================================== scanning ========

// // //      A scan now goes to /api/barcode/scan with intent SELL, so the SERVER
// // //      decides whether the unit may be sold: it refuses one that is already
// // //      sold, one that is in transit on a transfer, and one held at another
// // //      location, and says which. The till previously searched the barcode LIST
// // //      and took the first row, which reported none of that - a barcode already
// // //      billed at the next counter came back looking perfectly sellable.

// // //      Falls back to the item master only when the code is not a barcode at
// // //      all, which is how a loose item or a search by name still reaches the
// // //      bill.
// // //      ==================================================================== */
// // //   /* ARROW UP / DOWN REORDER THE BILL.

// // //      The highlighted line (activeRow) swaps places with the one above or
// // //      below it, and stays highlighted so it can be walked further. Nothing
// // //      about the line changes - only its position on the bill.

// // //      Keys aimed at a real field are left alone: the Qty / RSP / Disc boxes
// // //      and the dropdowns use the arrows themselves. The scan box is the one
// // //      exception, because an arrow there does nothing - unless its suggestion
// // //      list is open. */
// // //   useEffect(() => {
// // //     function onKey(e) {
// // //       if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
// // //       if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
// // //       const el = e.target;
// // //       const tag = String(el?.tagName || '').toLowerCase();
// // //       const inField = tag === 'input' || tag === 'textarea' || tag === 'select' || el?.isContentEditable;
// // //       if (inField && el?.dataset?.scanTarget === undefined) return;
// // //       if (inField && itemSuggestions.length) return;
// // //       if (activeRow === null) return;

// // //       const to = activeRow + (e.key === 'ArrowUp' ? -1 : 1);
// // //       if (to < 0 || to >= items.length) return;
// // //       e.preventDefault();
// // //       setItems((rows) => {
// // //         const next = [...rows];
// // //         [next[activeRow], next[to]] = [next[to], next[activeRow]];
// // //         return next;
// // //       });
// // //       setActiveRow(to);
// // //     }
// // //     window.addEventListener('keydown', onKey);
// // //     return () => window.removeEventListener('keydown', onKey);
// // //   }, [activeRow, items.length, itemSuggestions.length]);

// // //   /* Esc = BILL IT. With items on the bill and nothing else open, Esc opens
// // //      the payment popup (Multiple Pay); Esc again closes it back to the bill.
// // //      Any other popup open (calculator, held bills, customer form, shipping,
// // //      image preview) keeps Esc for itself. */
// // //   /* MANDATORY BEFORE PAY (user, 21-10-2026): a sales person on every line
// // //      (the header pick fills new lines; each line can also be set on its own),
// // //      the cash counter and the cashier. Checked when Pay is clicked, before
// // //      the payment popup opens, and again on submit. '' = all present. */
// // //   const noSalesPerson = canReadSalesPerson ? items.filter((item) => !item.salesPerson).length : 0;
// // //   /* a quantity on every line - an MTR line can be left at 0 or "0." while typing (22-10-2026) */
// // //   const noQty = items.some((item) => !(Number(item.qty) > 0));
// // //   const overReturnQtyItem = items.find(
// // //     (item) => item.isReturn && Number(item.closing || 0) > 0 && Number(item.qty || 0) > Number(item.closing) + 0.0005
// // //   );
// // //   const payBlockMsg = noQty ? 'Please enter the quantity on every line.'
// // //     : overReturnQtyItem
// // //     ? `Return quantity for ${overReturnQtyItem.barcodeNo || overReturnQtyItem.name} cannot exceed ${overReturnQtyItem.closing}.`
// // //     : noSalesPerson
// // //     ? (noSalesPerson === items.length ? 'Please select the Sales Person.' : 'Please select the Sales Person on every line (' + noSalesPerson + ' line(s) missing).')
// // //     : !counter ? 'Please select the Cash Counter.'
// // //       : !String(cashier || '').trim() ? 'Cashier is missing - please log in again.' : '';
// // //   /* TOP SALES PERSON -> ROWS (user, 21-10-2026): picking it at the top also
// // //      sets it on the item rows already on the bill that are empty or still
// // //      carry the previous top pick; a row set by hand to someone else keeps
// // //      its own. New scans take the top pick as before. */
// // //   function pickHeaderSalesPerson(value) {
// // //     if (!canReadSalesPerson) return;
// // //     const previous = salesPerson;
// // //     setSalesPerson(value);
// // //     setItems((rows) => rows.map((row) => (!row.salesPerson || row.salesPerson === previous ? { ...row, salesPerson: value || '' } : row)));
// // //   }
// // //   function openPay() {
// // //     if (payBlockMsg) { setMsg(payBlockMsg); beep('err'); return; }
// // //     setShowMultiplePay(true);
// // //   }

// // //   useEffect(() => {
// // //     function onEsc(e) {
// // //       if (e.key !== 'Escape') return;
// // //       if (showMultiplePay) { e.preventDefault(); setShowMultiplePay(false); return; }
// // //       if (showCalc || showHolds || showCustomerForm || showShipping || previewImage) return;
// // //       if (!items.length) return;
// // //       e.preventDefault();
// // //       openPay();
// // //     }
// // //     window.addEventListener('keydown', onEsc);
// // //     return () => window.removeEventListener('keydown', onEsc);
// // //     // eslint-disable-next-line react-hooks/exhaustive-deps
// // //   }, [showMultiplePay, showCalc, showHolds, showCustomerForm, showShipping, previewImage, items.length, payBlockMsg]);

// // //   const scannedCodes = useMemo(
// // //     () => items.map((row) => row.barcodeNo).filter(Boolean),
// // //     [items]
// // //   );

// // //   /* The same list, but readable BEFORE React has re-rendered.

// // //      scannedCodes above is state-derived, and a scan is asynchronous: three
// // //      quick triggers of a scanner all start while `items` is still empty, all
// // //      send `scanned: []`, and the server's duplicate check has nothing to catch
// // //      them with - so one piece of stock lands on the bill three times.

// // //      This ref is appended the instant a line is accepted, so the second scan
// // //      sees the first. It is re-derived from `items` whenever they change, which
// // //      is what lets a removed row be scanned again and what clears it on Clear
// // //      Screen and after a sale. */
// // //   const scannedRef = useRef([]);
// // //   useEffect(() => { scannedRef.current = scannedCodes; }, [scannedCodes]);

// // //   const addScanned = useCallback(async (raw) => {
// // //     /* ALWAYS SEARCHED IN CAPITALS (user, 26-10-2026). The app shows every
// // //        text box in capitals (globals.css) but a small-letter value stayed
// // //        small, and the barcode match is exact - so a typed "7a3075" looked
// // //        like 7A3075 yet came back "No item or barcode found". Barcodes are
// // //        stored in capitals; item / name searches ignore case anyway. */
// // //     const query = String(raw || '').trim().toUpperCase();
// // //     if (!query) return;

// // //     /* An exchange line has to be traceable to the sale it is coming back
// // //        from, so the invoice number is collected before anything is scanned. */


// // //     if (!business || !location) {
// // //       setMsg('Choose the business and location before scanning.');
// // //       beep('err');
// // //       return;
// // //     }

// // //     /* The FIRST line of an exchange is the piece coming back, so it is looked
// // //        up as a return (sold, on this invoice). Everything after it is the
// // //        replacement and goes through the normal SELL rules. */
// // //     const isReturnLeg = isExchange && !items.some((r) => r.isReturn);

// // //     /* Exchange: the piece decides the invoice, not the other way round. Its
// // //        past sales are listed and the operator picks one; the actual return scan
// // //        runs from that choice in takeExchangePick(). */
// // //     if (isReturnLeg) {
// // //       setExchangeBusy(true);
// // //       try {
// // //         const qs = new URLSearchParams({ code: query, business, location: location || '' });
// // //         const r = await fetch('/api/sell-pos/recent?' + qs, { cache: 'no-store' });
// // //         const d = await r.json();
// // //         const rows = d.rows || [];
// // //         if (!rows.length) {
// // //           setMsg(`No past sale found for "${query}".`);
// // //           beep('err');
// // //           return;
// // //         }
// // //         setExchangePick({ code: query, rows });
// // //         setCode('');
// // //       } catch {
// // //         setMsg('Could not look up past sales for that item.');
// // //         beep('err');
// // //       } finally {
// // //         setExchangeBusy(false);
// // //       }
// // //       return;
// // //     }

// // //     const res = await lookupBarcode(query, scannedRef.current);

// // //     if (res.ok) {
// // //       addBarcodeUnit(res.unit);
// // //       return;
// // //     }

// // //     /* A code the barcode engine does not recognise may still be an item
// // //        code or a product name - fall through to the item master. Anything
// // //        else is a real refusal and must be shown, not swallowed. */
// // //     if (res.code !== 'BARCODE_NOT_FOUND') {
// // //       setMsg(res.error);
      
// // //       beep('err');
// // //       return;
// // //     }

// // //     try {
// // //       const response = await fetch(`/api/item?perPage=10&business=${business}&search=${encodeURIComponent(query)}`);
// // //       const data = await response.json();
// // //       const hit = (data.rows || [])[0];
// // //       if (!hit) { setMsg(`No item or barcode found for "${query}"`); beep('err'); return; }

// // //       const detail = await fetch(`/api/item/${hit._id}/detail`).then((r) => r.json()).catch(() => ({}));
// // //       const item = detail.item || {};
// // //       const product = {
// // //         itemId: hit._id, barcodeNo: '', barcode: '',
// // //         code: item.itemCode || hit.itemCode || hit.name,
// // //         itemCode: item.itemCode || hit.itemCode || '',
// // //         name: item.name || hit.name,
// // //         description: item.description || hit.description || item.name || hit.name,
// // //         hsn: item.hsnCode || '', gst: Number(item.slabs?.[0]?.igst || 0), qty: 1,
// // //         rsp: Math.trunc(Number(item.rsp ?? hit.rsp ?? 0)), discountPct: 0, image: hit.image || '',
// // //         uom: item.uom || '', salesPerson: canReadSalesPerson ? (salesPerson || '') : '',
// // //       };
// // //       setItems((rows) => [{ ...product, isReturn: isExchange && !rows.some((r) => r.isReturn) }, ...rows]);
// // //       setActiveRow(0);
// // //       setSelectedProduct(product);
// // //       setCode(''); setMsg('');
// // //       beep('ok');
// // //     } catch {
// // //       setMsg('Item lookup failed');
// // //       beep('err');
// // //     }
// // //   }, [business, location, lookupBarcode, scannedCodes, salesPerson, beep, isExchange, items]);

// // //   /* The physical scanner: listens on the window, so it works with focus
// // //      anywhere on the till - which is the requirement that the operator should
// // //      not have to click into the search box first. */
// // //   useScanner(addScanned, { enabled: Boolean(business && location) });

// // //   /* Kept as the name the search box and the suggestion list already call. */
// // //   function scan() { return addScanned(code); }

// // //   /* The operator has chosen which sale the piece is coming back from. The scan
// // //      runs now, against THAT invoice, so the engine still refuses a piece that
// // //      was not sold on it. The line inherits the sales person off the chosen sale
// // //      - a return belongs to whoever made it, not to whoever is at the till. */
// // //   async function takeExchangePick(row) {
// // //     setExchangeBusy(true);
// // //     try {
// // //       setExchangeInvoiceId(row._id);
// // //       setExchangeParentNo(row.invoiceNo || '');
// // //       const res = await lookupReturn(row.barcodeNo || exchangePick?.code || '', []);
// // //       if (!res.ok) { setMsg(res.error); beep('err'); return; }
// // //       addBarcodeUnit(res.unit, {
// // //         ...(row.salesPerson ? { salesPerson: row.salesPerson } : {}),
// // //         ...(Number(row.qty) > 0 && Number(row.qty) < 1 ? { qty: Number(row.qty) } : {}),
// // //       });
// // //       setExchangePick(null);
// // //       beep('ok');
// // //     } finally {
// // //       setExchangeBusy(false);
// // //     }
// // //   }

// // //   /* Adds a unit the server has just validated. Newest first, so the piece just
// // //      scanned is the top row and the operator does not have to look down a long
// // //      bill to confirm it landed.

// // //      Exchange is unaffected: isReturn is decided from what is already on the
// // //      bill, not from position, so the first piece scanned is still the return
// // //      however the rows are ordered - it just sits at the BOTTOM once other
// // //      lines are added on top of it. */
// // //   /* `overrides` lets the exchange leg carry values belonging to the ORIGINAL
// // //      sale rather than to current till state - the sales person being the one
// // //      that matters. */
// // //   function addBarcodeUnit(unit, overrides = {}) {
// // //     /* Last gate before the row is pushed. The server refuses a repeat scan
// // //        too, but two scans that overlap can both pass it - see scannedRef.

// // //        The exchange RETURN leg is exempt, worked out exactly as setItems below
// // //        works out `isReturn`: the first line of an exchange is the piece coming
// // //        back, and it must be allowed on even if that barcode is somehow already
// // //        listed. Everything after it is an ordinary sale and is checked. */
// // //     const isReturnLeg = isExchange && !items.some((r) => r.isReturn);
// // //     const already = unit.barcodeNo
// // //       && !isReturnLeg
// // //       && scannedRef.current.some((b) => String(b) === String(unit.barcodeNo));
// // //     if (already) {
// // //       setMsg('Barcode ' + unit.barcodeNo + ' is already on this bill.');
// // //       beep('err');
// // //       setCode('');
// // //       setItemSuggestions([]);
// // //       return;
// // //     }
// // //     if (unit.barcodeNo) scannedRef.current = [...scannedRef.current, unit.barcodeNo];

// // //     const product = {
// // //       itemId: unit._id,
// // //       barcodeNo: unit.barcodeNo,
// // //       barcode: unit.barcodeNo,
// // //       code: unit.itemCode || unit.itemName,
// // //       itemCode: unit.itemCode || '',
// // //       name: unit.itemName || unit.description || unit.itemCode,
// // //       itemName: unit.itemName || unit.description || unit.itemCode,
// // //       description: unit.description || unit.itemName || '',
// // //       hsn: unit.hsn || '',
// // //       gst: Number(unit.gst || 0),
// // //       uom: unit.uom || '',
// // //       uomType: unit.uomType || '',
// // //       /* the label's group - decides whether the Stock - / + boxes are offered (30-10-2026) */
// // //       groupName: unit.groupName || '',
// // //       batchType: unit.batchType || '',
// // //       /* Always starts at 1 - the customer is usually buying one of what was
// // //          scanned, and a batch barcode holding 16 metres should not bill all 16
// // //          because it was passed over the scanner.

// // //          The unit's full quantity is still carried, as `closing` below: it is
// // //          the ceiling the stepper enforces, so 1 to 16 is reachable but 17 is
// // //          not. */
// // //       qty: 1,
// // //       /* This barcode's own stock quantity, straight off the barcodeLabel row
// // //          the server just validated - what prints as "Closing: n" and caps the
// // //          QTY stepper. Kept separate from `qty` above, which is the quantity
// // //          being SOLD and is edited by the operator. */
// // //       closing: Number(unit.availableQty || unit.qty) || 0,
// // //       /* whole rupees - the paise are dropped, as everywhere on the till */
// // //       rsp: Math.trunc(Number(unit.offerPrice || unit.rsp || 0)),
// // //       discountPct: 0,
// // //       image: unit.image || '',
// // //       grcNo: unit.grcNo || '',
// // //       salesPerson: canReadSalesPerson ? (salesPerson || '') : '',
// // //       ...(canReadSalesPerson ? overrides : { ...overrides, salesPerson: '' }),
// // //     };
// // //     setItems((rows) => [{ ...product, isReturn: isExchange && !rows.some((r) => r.isReturn) }, ...rows]);
// // //     setActiveRow(0);
// // //     setSelectedProduct(product);
// // //     setItemSuggestions([]);
// // //     setCode('');
// // //     setMsg('');

// // //     /* Where the cursor goes next depends on what was scanned.

// // //        BATCH  - one barcode stands for a whole lot, so the quantity is still
// // //                 unknown: the cursor lands in that row's Qty box, which clears
// // //                 itself ready to type.
// // //        UNIQUE - one barcode is one piece, quantity already known: the cursor
// // //                 goes straight back to the scan box for the next item.

// // //        Requested through state rather than moved here directly. The row does
// // //        not exist in the DOM until React has committed this update, and a
// // //        requestAnimationFrame can fire before that commit - which is why the
// // //        first attempt silently did nothing. The effect below runs after the
// // //        commit, when the input is really there. */
// // //     /* The jump into a BATCH row's Qty box is switched off (user,
// // //        13-10-2026): every scan, batch or unique, hands the cursor back to the
// // //        scan box. The cashier clicks the Qty box when a batch quantity needs
// // //        changing. The 'qty' target is left in the effect above, unused. */
// // //     setFocusAfterAdd('scan');
// // //     beep('ok');
// // //   }

// // //   /* The suggestion list hands over a row from the barcode list, which is a
// // //      display shape rather than a validated unit - so it goes back through the
// // //      same scan path instead of being trusted. */
// // //   function addBarcodeItem(barcodeHit) {
// // //     return addScanned(barcodeHit.barcodeNo || barcodeHit.itemCode);
// // //   }

// // //   const loadHolds = useCallback(async () => {
// // //     if (!business || !location) { setHolds([]); return; }
// // //     try {
// // //       const qs = new URLSearchParams({ business, location, finYear });
// // //       const r = await fetch('/api/pos-hold?' + qs, { cache: 'no-store' });
// // //       const d = await r.json();
// // //       setHolds(d.rows || []);
// // //     } catch { /* the badge is not worth an error banner */ }
// // //   }, [business, location, finYear]);

// // //   useEffect(() => { loadHolds(); }, [loadHolds]);

// // //   /* "Last Bill" label beside Main Reports (user, 21-10-2026) - the newest
// // //      bill number for this business / location / year. Saving a bill leaves
// // //      for the receipt, so loading on scope change is enough. */
// // //   const [lastBillNo, setLastBillNo] = useState('');
// // //   useEffect(() => {
// // //     if (!business) { setLastBillNo(''); return undefined; }
// // //     let live = true;
// // //     const qs = new URLSearchParams({ business, location: location || '', finYear });
// // //     fetch('/api/sell-pos/last?' + qs, { cache: 'no-store' })
// // //       .then((r) => r.json())
// // //       .then((d) => { if (live) setLastBillNo(d.invoiceNo || ''); })
// // //       .catch(() => { if (live) setLastBillNo(''); });
// // //     return () => { live = false; };
// // //   }, [business, location, finYear]);

// // //   /* Park the current bill and clear the screen for the next customer. */
// // //   async function holdBill() {
// // //     if (!items.length) { setMsg('Add an item before holding the bill.'); beep('err'); return; }
// // //     setHolding(true);
// // //     try {
// // //       const record = selectedCustomer || customerOptions.find((o) => o.value === customer)?.customer;
// // //       const r = await fetch('/api/pos-hold', {
// // //         method: 'POST',
// // //         headers: { 'Content-Type': 'application/json' },
// // //         body: JSON.stringify({
// // //           business, location, finYear,
// // //           data: {
// // //             date: saleDate,
// // //             customerId: canReadCustomer && customer !== 'walkin' ? customer : null,
// // //             customerName: canReadCustomer ? (customerOptions.find((o) => o.value === customer)?.label || '') : '',
// // //             customerContact: canReadCustomer ? (record?.billingMobile || '') : '',
// // //             customerSnapshot: canReadCustomer && customer !== 'walkin' ? (record || null) : null,
// // //             counterId: counter || null,
// // //             billingType: payMode,
// // //             exempted: 'NO',
// // //             salesPerson: canReadSalesPerson ? salesPerson : '',
// // //             items: canReadSalesPerson ? items : items.map(({ salesPerson: _sp, ...rest }) => rest),
// // //             shipping: Number(shipping || 0),
// // //             totalAmount: netAmount,
// // //             totalQty: qty,
// // //           },
// // //         }),
// // //       });
// // //       const d = await r.json();
// // //       if (!r.ok) { setMsg(d.error || 'Could not hold this bill'); beep('err'); return; }

// // //       clearTill();
// // //       await loadHolds();
// // //       setMsg('Bill held at ' + d.holdNo + '. Resume it from Held.');
// // //       beep('ok');
// // //     } catch {
// // //       setMsg('Could not hold this bill');
// // //       beep('err');
// // //     } finally {
// // //       setHolding(false);
// // //     }
// // //   }

// // //   /* Everything the Hold and Clear Screen paths both have to reset. Kept in one
// // //      place so a new till field cannot be added to one and forgotten in the
// // //      other - which is how a "cleared" screen keeps the last customer. */
// // //   function clearTill() {
// // //     setItems([]);
// // //     scannedRef.current = [];
// // //     setActiveRow(null);
// // //     /* the next bill is a different bill, and may be a different customer */
// // //     setRedeemPoints(0);
// // //     setLoyalty(null);
// // //     setSelectedProduct(null);
// // //     setCustomer('walkin');
// // //     setSelectedCustomer(null);
// // //     setCounter('');
// // //     setPayMode('Cash');
// // //     setSalesPerson('');
// // //     setShipping(0);
// // //     setShippingDraft('');
// // //     setLineDiscPct('');
// // //     setLineDiscAmt('');
// // //     setIsExchange(false);
// // //     setExchangePick(null);
// // //     setExchangeInvoiceId('');
// // //     setExchangeParentNo('');
// // //     setExchangeReturnId('');
// // //     setExchangeReturnNo('');
// // //     setExchangeReason('Exchange');
// // //   }

// // //   /* BILL IN PROGRESS SURVIVES A PAGE REFRESH (user, 22-10-2026). The lines
// // //      and the picks around them are kept in this browser's localStorage, one
// // //      copy per business / location / year, and put back when the till opens
// // //      on that scope with an empty bill. The copy is dropped when the bill is
// // //      emptied (Clear Screen, Hold, last line removed) and when it is saved,
// // //      so a billed sale can never come back. Stock is re-checked by the server
// // //      on save as always. */
// // //   const draftKey = business && location ? `posTillDraft:${business}:${location}:${finYear}` : '';
// // //   const draftLoadedRef = useRef('');      // the scope whose copy has been read
// // //   const draftJustLoadedRef = useRef(false);
// // //   useEffect(() => {
// // //     if (editId || exchangeReturnParam) return;
// // //     if (!draftKey || draftLoadedRef.current === draftKey) return;
// // //     draftLoadedRef.current = draftKey;
// // //     draftJustLoadedRef.current = true;
// // //     if (items.length) return;
// // //     try {
// // //       const saved = JSON.parse(window.localStorage.getItem(draftKey) || 'null');
// // //       if (!saved || !Array.isArray(saved.items) || !saved.items.length) return;
// // //       setItems(canReadSalesPerson ? saved.items : saved.items.map(({ salesPerson: _sp, ...rest }) => rest));
// // //       setActiveRow(null);
// // //       setSalesPerson(canReadSalesPerson ? (saved.salesPerson || '') : '');
// // //       setCounter(saved.counter || '');
// // //       setPayMode(saved.payMode || 'Cash');
// // //       setShipping(Number(saved.shipping || 0));
// // //       setLineDiscPct(saved.lineDiscPct || '');
// // //       setLineDiscAmt(saved.lineDiscAmt || '');
// // //       setSelectedProduct(saved.selectedProduct || null);
// // //       if (canReadCustomer && saved.customer && saved.customer !== 'walkin' && saved.customerOption) {
// // //         setCustomerOptions((rows) => [saved.customerOption, ...rows.filter((r) => r.value !== saved.customerOption.value && r.value !== 'walkin')]);
// // //         setCustomer(saved.customer);
// // //         setSelectedCustomer(saved.selectedCustomer || null);
// // //       }
// // //     } catch { /* storage blocked or a bad copy - start empty */ }
// // //     // eslint-disable-next-line react-hooks/exhaustive-deps
// // //   }, [draftKey]);
// // //   useEffect(() => {
// // //     if (editId || exchangeReturnParam || isExchange || items.some((r) => r.isReturn)) return;
// // //     if (!draftKey || draftLoadedRef.current !== draftKey) return;
// // //     /* the render that read the copy still has the empty bill - skip it so
// // //        the copy is not wiped before it lands */
// // //     if (draftJustLoadedRef.current) { draftJustLoadedRef.current = false; return; }
// // //     if (submittingRef.current) return;
// // //     try {
// // //       if (!items.length) { window.localStorage.removeItem(draftKey); return; }
// // //       const customerOption = customer !== 'walkin' ? customerOptions.find((o) => o.value === customer) || null : null;
// // //       window.localStorage.setItem(draftKey, JSON.stringify({
// // //         items, salesPerson, counter, payMode, shipping, lineDiscPct, lineDiscAmt, selectedProduct,
// // //         customer, selectedCustomer, customerOption: customerOption && { value: customerOption.value, label: customerOption.label, customer: customerOption.customer },
// // //       }));
// // //     } catch { /* storage full or blocked - the bill still works, it just won't survive a refresh */ }
// // //   }, [draftKey, items, salesPerson, counter, payMode, shipping, lineDiscPct, lineDiscAmt, selectedProduct, customer, selectedCustomer, customerOptions]);

// // //   /* Pull a parked bill back onto the screen. The hold is deleted as it is
// // //      resumed, so the same one cannot be opened at two counters and billed
// // //      twice. */
// // //   async function resumeHold(id) {
// // //     try {
// // //       const r = await fetch('/api/pos-hold/' + id, { cache: 'no-store' });
// // //       const d = await r.json();
// // //       if (!r.ok || !d.doc) { setMsg('That held bill is no longer available'); beep('err'); return; }

// // //       const h = d.doc;
// // //       const resumedItems = Array.isArray(h.items) ? h.items : [];
// // //       setItems(canReadSalesPerson ? resumedItems : resumedItems.map(({ salesPerson: _sp, ...rest }) => rest));
// // //       setActiveRow(null);
// // //       setRedeemPoints(0);
// // //       setLoyalty(null);
// // //       if (canReadCustomer && h.customerId) {
// // //         const resumedId = String(h.customerId);
// // //         const resumedSnap = h.customerSnapshot || null;
// // //         const resumedLabel = h.customerName
// // //           || (resumedSnap ? customerLabel(resumedSnap) : '')
// // //           || resumedId;
// // //         setCustomerOptions((rows) => [
// // //           { value: resumedId, label: resumedLabel, customer: resumedSnap },
// // //           ...rows.filter((row) => row.value !== resumedId && row.value !== 'walkin'),
// // //         ]);
// // //         setCustomer(resumedId);
// // //         setSelectedCustomer(resumedSnap);
// // //       } else {
// // //         setCustomer('walkin');
// // //         setSelectedCustomer(null);
// // //       }
// // //       setCounter(h.counterId ? String(h.counterId) : '');
// // //       setPayMode(h.billingType || 'Cash');
// // //       setSalesPerson(canReadSalesPerson ? (h.salesPerson || '') : '');
// // //       setShipping(Number(h.shipping || 0));
// // //       if (h.date) setSaleDate(String(h.date).slice(0, 10));

// // //       await fetch('/api/pos-hold/' + id, { method: 'DELETE' });
// // //       setShowHolds(false);
// // //       await loadHolds();
// // //       setMsg('');
// // //       beep('ok');
// // //     } catch {
// // //       setMsg('Could not resume that bill');
// // //       beep('err');
// // //     }
// // //   }

// // //   async function discardHold(id) {
// // //     if (!window.confirm('Discard this held bill?')) return;
// // //     await fetch('/api/pos-hold/' + id, { method: 'DELETE' }).catch(() => {});
// // //     await loadHolds();
// // //   }

// // //   function useExistingCustomer(existing) {
// // //     if (!existing?._id) return;
// // //     const id = String(existing._id);
// // //     const option = { value: id, label: customerLabel(existing), customer: existing };
// // //     setRedeemPoints(0);
// // //     setLoyalty(null);
// // //     setCustomerOptions([option, { value: 'walkin', label: 'Walk-in Customer' }]);
// // //     setCustomer(id);
// // //     setSelectedCustomer(existing);
// // //     setCustomerSearch('');
// // //     setCustomerFormError('');
// // //     setExistingCustomerMatch(null);
// // //     setShowCustomerForm(false);
// // //     setMsg('');
// // //   }

// // //   async function saveCustomer(event) {
// // //     event.preventDefault();
// // //     setCustomerFormError('');
// // //     setExistingCustomerMatch(null);
// // //     if (!customerForm.typeId) {
// // //       setCustomerFormError('Create a customer type in Customer Type master first.');
// // //       return;
// // //     }
// // //     setSavingCustomer(true);

// // //     const payload = customerForm.businessType === 'Registered'
// // //       ? {
// // //         ...customerForm,
// // //         firstName: String(customerForm.firstName || '').trim()
// // //           || String(customerForm.businessName || '').trim(),
// // //         prefix: '',
// // //         gender: '',
// // //       }
// // //       : { ...customerForm, gstNo: '', businessName: '' };
// // //     /* A cashier's type is not theirs to choose - pin it to POS CUSTOMER even
// // //        if the form state somehow carries another id. The server enforces the
// // //        same rule, so this is belt-and-braces, not the only check. */
// // //     /* the popup's Type box is editable for every role now - only an empty
// // //        selection falls back to POS CUSTOMER for cashiers */

// // //     try {
// // //       const response = await fetch('/api/customer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ business, quick: true, data: payload }) });
// // //       const data = await response.json();
// // //       if (response.status === 409 && data.existingCustomer) {
// // //         setExistingCustomerMatch(data.existingCustomer);
// // //         setCustomerFormError(data.error || 'A customer with this mobile number already exists.');
// // //         return;
// // //       }
// // //       if (!response.ok) throw new Error(data.errors ? Object.values(data.errors).join(', ') : data.error || 'Unable to save customer');
// // //       const savedCustomer = { ...customerForm, contactId: data.customer?.contactId || '', _id: data.id, typeId: data.customer?.typeId || customerForm.typeId };
// // //       const option = { value: data.id, label: customerLabel(savedCustomer), customer: savedCustomer };
// // //       setRedeemPoints(0);
// // //       setLoyalty(null);
// // //       setCustomerOptions([option, { value: 'walkin', label: 'Walk-in Customer' }]);
// // //       setCustomer(data.id);
// // //       setSelectedCustomer(savedCustomer);
// // //       setCustomerSearch('');
// // //       setShowCustomerForm(false);
// // //       setCustomerForm({ ...CUSTOMER_DEFAULTS, typeId: customerForm.typeId });
// // //       setMsg('');
// // //     } catch (error) { setCustomerFormError(error.message); } finally { setSavingCustomer(false); }
// // //   }

// // //   function closeCustomerForm() {
// // //     setShowCustomerForm(false);
// // //     setCustomerFormError('');
// // //     setExistingCustomerMatch(null);
// // //     setCustomerSearch('');
// // //     setCustomer('walkin');
// // //     setSelectedCustomer(null);
// // //     setRedeemPoints(0);
// // //     setLoyalty(null);
// // //   }

// // //   /* Opens a blank Add Customer form. Reached two ways: the "add" row the
// // //      dropdown offers when a searched phone number matches nobody, and the +
// // //      button next to the picker - the deployed till has both. Any digits already
// // //      typed into the search box are carried into Mobile so they are not retyped. */
// // //   function openCustomerForm() {
// // //     if (!canCreateCustomer) return;
// // //     setCustomerFormError('');
// // //     setExistingCustomerMatch(null);
// // //     setCustomer('walkin');
// // //     setSelectedCustomer(null);
// // //     setRedeemPoints(0);
// // //     setLoyalty(null);
// // //     setCustomerForm((current) => ({
// // //       ...CUSTOMER_DEFAULTS,
// // //       /* POS CUSTOMER is the default for every role; the operator may pick
// // //          any other Customer contact type before saving */
// // //       typeId: posTypeId || retailFirst(customerTypes) || current.typeId || '',
// // //       billingMobile: customerSearch.trim(),
// // //     }));
// // //     setShowCustomerForm(true);
// // //   }

// // //   /* The type options load asynchronously. If the modal is already open when
// // //      they arrive (or the role answer lands after it opened), a cashier's Type
// // //      box is re-pinned to POS CUSTOMER rather than left on whatever it had. */
// // //   useEffect(() => {
// // //     /* fill an EMPTY type with POS CUSTOMER once the options arrive - never
// // //        overwrite a type the operator already picked */
// // //     if (!showCustomerForm || !posTypeId) return;
// // //     setCustomerForm((current) => (
// // //       current.typeId ? current : { ...current, typeId: posTypeId }
// // //     ));
// // //   }, [isCashier, showCustomerForm, posTypeId]);

// // //   function selectCustomer(value) {
// // //     const option = customerOptions.find((row) => row.value === value);
// // //     if (option?.addCustomer) { openCustomerForm(); return; }
// // //     setRedeemPoints(0);
// // //     setLoyalty(null);
// // //     if (!value || value === 'walkin') {
// // //       setCustomer('walkin');
// // //       setSelectedCustomer(null);
// // //       setCustomerSearch('');
// // //       return;
// // //     }
// // //     setCustomer(value);
// // //     setSelectedCustomer(option?.customer || null);
// // //     setCustomerSearch('');
// // //   }

// // //   /* A line added in exchange mode is stock coming back, so its money and its
// // //      quantity both carry a minus. The row keeps a POSITIVE qty on screen - the
// // //      cashier counts pieces, not signed pieces - and the sign is applied here,
// // //      once, where every total is derived. */
// // //   const rows = items.map((row) => {
// // //     const sign = row.isReturn ? -1 : 1;
// // //     const gross = Number(row.rsp || 0) * Number(row.qty || 0);
// // //     return {
// // //       ...row,
// // //       discountAmount: round2(sign * gross * Number(row.discountPct || 0) / 100),
// // //       lineTotal: round2(sign * gross * (1 - Number(row.discountPct || 0) / 100)),
// // //     };
// // //   });
// // //   const qty = roundStepQty(rows.reduce((sum, row) => sum + (row.isReturn ? -1 : 1) * Number(row.qty || 0), 0), 2);
// // //   /* The same total split into pieces and metres - 1 saree and 10.5 metres
// // //      is not 11.5 of anything. A barcoded line carries its own uomType; any
// // //      other line is read from its UOM text by uomTypeOf(), the app's one rule
// // //      for "is this metres" (the POS list's Qty Sold card uses the same). */
// // //   const qtyOf = (kind) => Math.round(rows.reduce((sum, row) => {
// // //     const stored = String(row.uomType || '').trim().toUpperCase();
// // //     const type = stored === 'PC' || stored === 'MTR' ? stored : uomTypeOf(row.uom);
// // //     return type === kind ? sum + (row.isReturn ? -1 : 1) * Number(row.qty || 0) : sum;
// // //   }, 0) * 100) / 100;
// // //   const qtyPc = qtyOf('PC');
// // //   const qtyMtr = qtyOf('MTR');
  
// // //   // sagar


// // //   // const billValue = rows.reduce((sum, row) => sum + row.lineTotal, 0);
// // //   // const tax = exempted ? 0 : rows.reduce((sum, row) => sum + row.lineTotal * Number(row.gst || 0) / 100, 0);
// // //   // /* Net amount = goods + tax + shipping. Every place that used to add
// // //   //    `billValue + tax` now reads this, so the footer, the Total Payable bar,
// // //   //    the payment dialog and the figure POSTed to the server cannot drift
// // //   //    apart once a shipping charge is on the bill. */
// // //   // const netAmount = billValue + tax + Number(shipping || 0);


















// // // ///////new code without tax add on top of bill value
// // //   const billValue = round2(rows.reduce((sum, row) => sum + row.lineTotal, 0));
// // //   /* RSP is GST-inclusive, as on the deployed till: the customer pays the
// // //      ticket price and the tax is backed OUT of it for the record, never added
// // //      on top. 295 at 5% bills 295, of which 14.05 is tax and 280.95 taxable. */
// // //   const tax = round2(rows.reduce((sum, row) => {
// // //     const rate = Number(row.gst || 0);
// // //     return sum + (row.lineTotal - row.lineTotal / (1 + rate / 100));
// // //   }, 0));
// // //   const taxableAmount = round2(billValue - tax);
// // //   /* Final Net Amount rounds once to the nearest whole rupee (>= 0.50 up, < 0.50 down)
// // //      without altering GST, taxable amount, discounts, or line totals. */
// // //   const rawNetAmount = round2(billValue + Number(shipping || 0));
// // //   const netAmount = roundRupee(rawNetAmount);




// // //   /* ------------------------------------------------------------------
// // //      LOYALTY POINTS.

// // //      Three things, all of which stay at nothing unless the business has an
// // //      active Loyalty Point master AND a named customer is on the bill: what
// // //      they hold, how much of it this bill may take, and how many the cashier
// // //      has chosen to spend.

// // //      The server decides all of it again on save. This is the screen agreeing
// // //      with the customer, not the authority on their balance - another counter
// // //      may have spent the same points while this bill was being rung up, and
// // //      that is refused there. See app/api/sell-pos/route.js.
// // //      ------------------------------------------------------------------ */
// // //   const [loyalty, setLoyalty] = useState(null);
// // //   const [redeemPoints, setRedeemPoints] = useState(0);

// // //   /* Clear any applied redemption immediately on business/customer switch so
// // //      stale values from the previous customer can never leak while re-checking. */
// // //   useEffect(() => {
// // //     setRedeemPoints(0);
// // //     setLoyalty(null);
// // //   }, [business, customer]);

// // //   useEffect(() => {
// // //     if (!business || !canReadCustomer) { setLoyalty(null); return undefined; }

// // //     let off = false;
// // //     const qs = new URLSearchParams({
// // //       business,
// // //       customer: customer === 'walkin' ? '' : customer,
// // //       amount: String(netAmount || 0),
// // //     });
// // //     if (saleDate) qs.set('date', saleDate);

// // //     fetch('/api/loyalty?' + qs, { cache: 'no-store' })
// // //       .then((r) => r.json())
// // //       .then((d) => {
// // //         if (off) return;
// // //         setLoyalty(d && d.active ? d : null);
// // //       })
// // //       .catch(() => { if (!off) setLoyalty(null); });

// // //     return () => { off = true; };
// // //   }, [business, customer, netAmount, saleDate, canReadCustomer]);

// // //   /* Eligible only when BOTH global loyalty is active AND the customer's
// // //      Contact Type has loyaltyPointsApplicable enabled. */
// // //   const loyaltyEligible = Boolean(
// // //     canReadCustomer && loyalty && loyalty.active && loyalty.eligible === true && customer !== 'walkin'
// // //   );

// // //   /* A choice cannot outlive what allows it. Switching customer, emptying the
// // //      bill or discounting it below the redemption minimum all change what may
// // //      be spent, and a figure left over from the previous state would be refused
// // //      on save with a message the cashier has no way to connect to what they
// // //      did. Trimmed rather than cleared, so a smaller allowance keeps as much of
// // //      the intent as it can. */
// // //   const maxRedeem = loyaltyEligible ? Number(loyalty.allowedPoints || 0) : 0;
// // //   useEffect(() => {
// // //     if (!loyaltyEligible) {
// // //       setRedeemPoints(0);
// // //       return;
// // //     }
// // //     setRedeemPoints((current) => (current > maxRedeem ? maxRedeem : current));
// // //   }, [loyaltyEligible, maxRedeem]);

// // //   const redeemAmount = loyaltyEligible ? round2(redeemPoints * Number(loyalty.pointsToInr || 0)) : 0;
// // //   /* what the customer actually hands over */
// // //   const payableAfterPoints = round2(Math.max(0, netAmount - redeemAmount));

// // //   /* WHAT THIS BILL WILL EARN - shown before it is rung up, so the cashier can
// // //      answer "how many will I get" without guessing.

// // //      Uses the unrounded Taxable Amount (less any redeemed loyalty amount so
// // //      spending points does not earn more of them) and rounds ONLY the final
// // //      loyalty points result to the nearest whole number (>= 0.50 up, < 0.50 down). */
// // //   const earnPreview = (() => {
// // //     const earnBase = Math.max(0, Number(taxableAmount || 0) - redeemAmount);
// // //     if (!loyaltyEligible || earnBase <= 0) return 0;
// // //     /* the six-field master: one point per every purchaseAmountForOnePoint
// // //        rupees. The percentage arithmetic below only serves a config saved
// // //        before that master and never re-saved. */
// // //     if (loyalty.perAmountModel) {
// // //       const per = Number(loyalty.purchaseAmountForOnePoint || 0);
// // //       return per > 0 ? Math.round(earnBase / per + Number.EPSILON) : 0;
// // //     }
// // //     const pct = Number(loyalty.earningPercentage || 0);
// // //     if (pct <= 0) return 0;
// // //     const min = Number(loyalty.minPurchaseAmount || 0);
// // //     if (min > 0 && earnBase < min) return 0;
// // //     const cap = Number(loyalty.maxRewardPoint || 0);
// // //     const points = Math.round((earnBase * pct) / 100 + Number.EPSILON);
// // //     return Math.max(0, cap > 0 ? Math.min(points, cap) : points);
// // //   })();

// // //   const balanceAfterBill = loyaltyEligible
// // //     ? Math.max(0, Number(loyalty.balance || 0) - redeemPoints + earnPreview)
// // //     : 0;

// // //   const timeStr = (() => {
// // //     if (!now) return '';
// // //     const hours24 = now.getHours();
// // //     const minutes = String(now.getMinutes()).padStart(2, '0');
// // //     const suffix = hours24 < 12 ? 'AM' : 'PM';
// // //     const hours12 = hours24 % 12 || 12;
// // //     return `${hours12}:${minutes} ${suffix}`;
// // //   })();

// // //   async function submitPayment(paymentData) {
// // //     /* ONE SAVE PER BILL (user, 22-10-2026): a second Submit click while the
// // //        first is still saving made a second invoice. The ref locks at once
// // //        (state alone updates too late for a quick double click); it is let go
// // //        only on an error - on success the till leaves for the receipt. */
// // //     if (submittingRef.current) return;
// // //     const hasReturnLines = items.some((row) => row.isReturn);
// // //     if (!items.length || (!hasReturnLines && !exchangeReturnId && netAmount <= 0)) {
// // //       setMsg('Add an item before submitting payment.');
// // //       return;
// // //     }
// // //     /* the same mandatory check as openPay(), again on submit (user,
// // //        21-10-2026). The popup closes so the message is seen. */
// // //     if (payBlockMsg) { setShowMultiplePay(false); setMsg(payBlockMsg); beep('err'); return; }
// // //     submittingRef.current = true;
// // //     setSubmitting(true);
// // //     try {
// // //       const paid = paymentData.payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
// // //       const customerRecord = canReadCustomer
// // //         ? (selectedCustomer || customerOptions.find((option) => option.value === customer)?.customer)
// // //         : null;
// // //       const submitItems = canReadSalesPerson
// // //         ? items
// // //         : items.map(({ salesPerson: _sp, ...rest }) => rest);
// // //       const response = await fetch(editId ? `/api/sell-pos/${editId}` : '/api/sell-pos', {
// // //         method: editId ? 'PUT' : 'POST',
// // //         headers: { 'Content-Type': 'application/json' },
// // //         body: JSON.stringify({
// // //           business, location, finYear,
// // //           data: {
// // //             date: saleDate, finYear,
// // //             customerId: canReadCustomer && customer !== 'walkin' ? customer : null,
// // //             customerContact: canReadCustomer ? (customerRecord?.billingMobile || '') : '',
// // //             customerSnapshot: canReadCustomer && customer !== 'walkin' ? (customerRecord || null) : null,
// // //             counterId: counter || null,
// // //             billingType: payMode,
// // //             exempted: 'NO',
// // //             items: submitItems,
// // //             payments: paymentData.payments,
// // //             sellNote: paymentData.sellNote,
// // //             staffNote: paymentData.staffNote,
// // //             salesChannel: paymentData.salesChannel || '',
// // //             shipping: Number(shipping || 0),
// // //             totalAmount: netAmount,
// // //             paid,
// // //             exchangeInvoiceId: !editId && exchangeInvoiceId ? exchangeInvoiceId : undefined,
// // //             exchangeReturnId: !editId && exchangeReturnId ? exchangeReturnId : undefined,
// // //             exchangeReason: !editId && (isExchange || hasReturnLines) ? exchangeReason : undefined,
// // //             /* the server re-reads the balance and the master and decides for itself; this is the request, not the ruling */
// // //             loyaltyRedeemPoints: loyaltyEligible ? redeemPoints : 0,
// // //             loyaltySchemeId: loyaltyEligible ? (loyalty?.schemeId || '') : '',
// // //           },
// // //         }),
// // //       });
// // //       const data = await response.json();
// // //       if (!response.ok) throw new Error(data.error || 'Unable to save POS invoice');
// // //       /* billed - the refresh copy of this bill must not come back */
// // //       try { if (draftKey) window.localStorage.removeItem(draftKey); } catch { /* nothing kept */ }
// // //       setShowMultiplePay(false);
// // //       /* straight to the receipt, ready to print (user, 12-10-2026); its
// // //          Close button returns to the POS list as before */
// // //       router.push(data.id ? '/admin/transaction/sell/pos/print/' + data.id : '/admin/transaction/sell/pos');
// // //     } catch (error) {
// // //       submittingRef.current = false;
// // //       setSubmitting(false);
// // //       setMsg(error.message);
// // //     }
// // //   }

// // //   return (
// // //     <div className="pos-till fixed inset-0 z-50 flex flex-col overflow-auto bg-white">
// // //       {/* TOP AREA (user, 21-10-2026): the scanned item's photo moved out of
// // //           the header into its own column on the right, spanning the header
// // //           and the date / customer row, so it can be shown bigger.
// // //           (user, 27-10-2026) the three rows spread evenly down the photo's
// // //           height, so there is no empty gap under the Cash row - layout only */}
// // //       <div className="flex items-stretch"><div className="flex min-w-0 flex-1 flex-col justify-evenly pb-2">
// // //       <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-[13.5px]">{/* The till fills the screen and has no sidebar, so without this the only
// // //           way out is the browser's own Back. It goes to the POS list - the
// // //           screen whose ADD button opens this one - and carries the scope so the
// // //           list lands on the same business, location and year. */}<button type="button" aria-label="Back to POS list" title="Back to POS list" className="flex h-8 w-9 items-center justify-center rounded border border-line bg-white text-ink hover:bg-pillgrey" onClick={() => router.push(`/admin/transaction/sell/pos?business=${business || ''}&location=${location || ''}&finYear=${finYear || ''}`)}><Icon name="back" size={16} /></button><span className="text-inkmuted">Business:</span><select className="f-input w-64 disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" value={business} disabled={isCompanyLocked} onChange={(e) => changeBusiness(e.target.value)}><option value="">Select business</option>{businesses.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><span className="text-inkmuted">Location:</span><select className="f-input w-64 disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" value={location} onChange={(e) => changeLocation(e.target.value)} disabled={!business || isLocationLocked}><option value="">Select location</option>{locations.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><span className="flex items-center gap-1.5 whitespace-nowrap text-cell">{timeStr}</span>{/* calculator sits beside the clock */}<div className="relative"><button type="button" aria-label="Calculator" title="Calculator" className={'flex h-8 w-9 items-center justify-center rounded ' + (showCalc ? 'bg-[#dbe6f7] text-brand' : 'bg-brand text-white')} onClick={() => setShowCalc((v) => !v)}><Icon name="calculator" size={15} /></button>{showCalc && <Calculator onClose={() => setShowCalc(false)} />}</div>{canReadMasterStockReport && (/* Main Reports, in a tab of its own so the bill in progress stays put */<button type="button" title="Main Reports - Master Stock Report" className="flex h-8 items-center gap-1.5 rounded bg-brand px-2.5 text-[12.5px] font-semibold text-white hover:opacity-90" onClick={() => window.open('/admin/report/master-stock-report', '_blank')}><Icon name="chart" size={14} /> Main Reports</button>)}{/* last bill number (user, 21-10-2026) */}<span className="flex h-8 items-center rounded border border-line bg-[#f3f4f6] px-2.5 text-[12.5px] font-semibold text-ink" title="Last bill number">Last Bill:&nbsp;<span className="text-brand">{lastBillNo || '-'}</span></span><span className="flex-1" />{/* The four buttons that sat after the Calculator - refresh, register,
// // //           ledger and a chevron - are gone. They carried no onClick at all, so
// // //           every one of them was a dead control: it looked pressable and did
// // //           nothing. The Calculator above is the only one of the five that was
// // //           ever wired, and it stays. */}</div>
// // //       <div className={'grid grid-cols-1 gap-2 px-4 ' + ((canReadSalesPerson && canReadCustomer) ? 'md:grid-cols-[1fr_1fr_0.85fr_0.7fr]' : (canReadSalesPerson || canReadCustomer) ? 'md:grid-cols-[1fr_1fr_0.7fr]' : 'md:grid-cols-[1fr_0.7fr]')}><input className="f-input" type="date" value={saleDate} onChange={(e) => setSaleDate(e.target.value)} />{canReadSalesPerson && <MultiSelect mode="single" options={salesPeople} value={salesPerson} placeholder="Sales Person" onChange={pickHeaderSalesPerson} />}{canReadCustomer && <div className="flex items-center gap-2"><div className="min-w-0 flex-1"><MultiSelect mode="single" options={customerOptions} value={customer} placeholder="Walk-in Customer / phone number" filterLocally={false} onSearch={setCustomerSearch} onChange={selectCustomer} /></div></div>}<input className="f-input" value={cashier} readOnly /></div>
// // //       <div className="mt-2 grid grid-cols-1 items-center gap-2 px-4 md:grid-cols-[1fr_1.5fr_1fr_auto]"><select className="f-input" value={payMode} onChange={(e) => setPayMode(e.target.value)}>{PAYMENT_MODES.map((mode) => <option key={mode}>{mode}</option>)}</select><div className="relative"><input ref={scanRef} data-scan-target="" className="f-input" placeholder="Scan barcode, or type a product name / SKU" value={code} /* typed in CAPITALS (user, 26-10-2026) - the screen only showed capitals, the value stayed as typed */ onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => { if (['Enter', 'F9', 'Tab'].includes(e.key)) { e.preventDefault(); scan(); } }} />{scanBusy && <span className="absolute right-2 top-2 text-[11px] text-inkmuted">checking...</span>}{itemSuggestions.length > 0 && <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-auto rounded border border-line bg-white shadow-lg">{itemSuggestions.map((item) => <button type="button" key={item._id} className="flex w-full items-center gap-2 border-b border-line px-3 py-2 text-left text-[12px] hover:bg-[#f4f7fb]" onClick={() => addBarcodeItem(item)}><ProductImage src={item.productImageUrl} alt={item.itemId || item.itemCode} size={44} /><span className="min-w-0 flex-1"><b className="block truncate">{item.itemId || item.description || item.itemCode}</b><span className="text-inkmuted">{item.barcodeNo} · RSP {money(item.rsp)}{item.availableQty ? ' · ' + item.availableQty + ' ' + (item.uom || '') + ' avail' : ''}</span></span></button>)}</div>}</div><select className="f-input disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" value={counter} disabled={counterLocked} title={counterLocked ? 'Your assigned cash counter' : undefined} onChange={(e) => setCounter(e.target.value)}><option value="">Select Cash Counter</option>{counterChoices.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><div className="flex items-center gap-3 whitespace-nowrap"><button type="button" className="btn bg-danger px-2 py-1 text-white disabled:opacity-50" title={!canPosReturn ? 'Requires POS Return permission' : (editId ? 'Return or exchange items from this invoice' : 'Process a customer return against a previous bill')} disabled={permsReady && !canPosReturn} onClick={() => { if (!canPosReturn) { setMsg('You do not have permission to process POS returns.'); beep('err'); return; } if (editId) { setReturnModalExchangeHint(false); setShowReturnModal(true); return; } const activeCode = activeRow !== null ? (items[activeRow]?.barcodeNo || '') : ''; const qs = new URLSearchParams({ business: business || '', location: location || '', finYear: finYear || '' }); if (customer && customer !== 'walkin') qs.set('customer', customer); if (activeCode) qs.set('barcode', activeCode); const w = window.open(`/admin/transaction/sell/pos-return/add?${qs}`, '_blank'); if (w) { try { w.opener = null; } catch { /* cross-origin */ } } }}><Icon name="undo" size={13} /> Return / Refund</button><label className={'flex items-center gap-1 ' + (permsReady && !canPosReturn ? 'cursor-not-allowed opacity-50' : 'cursor-pointer')} title={!canPosReturn ? 'Requires POS Return permission' : (editId ? 'Return an item from this invoice and start a new exchange sale' : 'Take goods back against a previous bill')}><input type="checkbox" disabled={permsReady && !canPosReturn} checked={isExchange} onChange={(e) => { if (!canPosReturn) { setMsg('You do not have permission to process POS returns / exchanges.'); beep('err'); return; } if (editId) { setReturnModalExchangeHint(true); setShowReturnModal(true); return; } setIsExchange(e.target.checked); setExchangePick(null); setExchangeInvoiceId(''); setExchangeParentNo(''); setExchangeReturnId(''); setExchangeReturnNo(''); }} /> Exchange</label></div></div>
// // //       </div>{selectedProduct && <div className="flex shrink-0 flex-col items-center justify-center gap-1 border-l border-line px-4 py-2"><ProductImage src={selectedProduct.image} alt={selectedProduct.name} size={170} width={300} onOpen={() => setPreviewImage({ src: selectedProduct.image, alt: selectedProduct.name })} /><span className="max-w-[300px] truncate text-[12px] font-semibold">{selectedProduct.barcode || selectedProduct.code}</span></div>}</div>
// // //       {/* The customer summary strip that used to sit here - name, contact id,
// // //           phone, Bills / Spent / Last, and an expandable purchase history - has
// // //           been taken out at the counter's request. Picking a customer now only
// // //           fills the picker above.

// // //           CustomerProfilePanel itself is untouched and still used elsewhere;
// // //           removing the render also stops the /api/customer/<id>/history call it
// // //           made on every customer change, which is why the row used to sit on
// // //           "Loading history..." for a moment. */}
// // //       {previewImage && <div className={'fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-6' + (previewImage.hover ? ' pointer-events-none' : '')} onClick={() => setPreviewImage(null)}><div className="relative max-h-[70vh] max-w-2xl rounded bg-white p-2 shadow-2xl" onClick={(e) => e.stopPropagation()}>{!previewImage.hover && <button type="button" aria-label="Close image preview" className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white" onClick={() => setPreviewImage(null)}><Icon name="x" size={16} /></button>}<img src={previewImage.src} alt={previewImage.alt} className="max-h-[65vh] max-w-[60vw] object-contain" /></div></div>}
// // //       {editId && (
// // //         <div className="mx-4 mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-[#bfd7ff] bg-[#eef5ff] px-3 py-2 text-[12.5px] text-ink">
// // //           <div>
// // //             <b>Editing Invoice {editMeta?.invoiceNo || editId}</b>
// // //             <span className="ml-2 text-inkmuted">Only prices, discounts &amp; notes save directly. Click <b>Return / Refund</b> or <b>Exchange</b> above to process product returns cleanly.</span>
// // //             {editMeta?.returns?.length > 0 && (
// // //               <span className="ml-2 font-medium text-[#92400e]">
// // //                 · Returns: {editMeta.returns.map((r) => `${r.invoiceNo} (${money(r.refundAmount)})`).join(', ')}
// // //               </span>
// // //             )}
// // //           </div>
// // //           {canPosReturn && (
// // //             <div className="flex items-center gap-2">
// // //               <button type="button" className="btn h-7 bg-danger px-2 text-[12px] text-white" onClick={() => { setReturnModalExchangeHint(false); setShowReturnModal(true); }}>
// // //                 <Icon name="undo" size={12} /> Process Return
// // //               </button>
// // //               <button type="button" className="btn h-7 bg-[#2563a9] px-2 text-[12px] text-white" onClick={() => { setReturnModalExchangeHint(true); setShowReturnModal(true); }}>
// // //                 <Icon name="shuffle" size={12} /> Exchange Item
// // //               </button>
// // //             </div>
// // //           )}
// // //         </div>
// // //       )}
// // //       {!editId && (isExchange || exchangeReturnId) && (exchangeParentNo || exchangeReturnNo) && (
// // //         <div className="mx-4 mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-[#fde68a] bg-[#fffbeb] px-3 py-2 text-[12.5px] text-[#92400e]">
// // //           <div>
// // //             <b>Exchange Mode</b>
// // //             {exchangeParentNo && <span> · Returning from <b>{exchangeParentNo}</b></span>}
// // //             {exchangeReturnNo && <span> · Credit Note <b>{exchangeReturnNo}</b></span>}
// // //             <span className="ml-2">Scan new replacement products; saving creates a new linked exchange invoice without overwriting the original bill.</span>
// // //           </div>
// // //         </div>
// // //       )}
// // //       {msg && <div className="mx-4 mt-2 flash flash-err whitespace-pre-line">{msg}</div>}
// // //       <div className="mt-3 flex-1 overflow-x-auto px-4"><table className="dt"><thead><tr>{['Sl. No.', 'Stock', 'Barcode', 'Print Description', 'Item Code', 'HSN', 'GST%', 'Qty', 'RSP Price', 'Disc %', 'Disc Amt', 'Net Amount', ...(canReadSalesPerson ? ['Sales Person'] : []), 'Image', ''].map((heading) => <th key={heading} className={'!whitespace-normal !leading-tight' + (heading === 'Sl. No.' ? ' !w-12 !px-1.5 !text-center' : '') + (heading === 'Print Description' ? ' !w-[250px]' : '') + (heading === 'Qty' ? ' !w-[180px]' : '')}>{heading}</th>)}</tr></thead><tbody>{rows.length === 0 ? <tr><td colSpan={canReadSalesPerson ? 15 : 14} className="dt-empty">No Items Added</td></tr> : rows.map((row, index) => <tr key={`${row.itemId}-${index}`} className={'cursor-pointer ' + (index === activeRow ? '!bg-[#ffe08a] outline outline-2 -outline-offset-2 outline-[#e0a800]' : '!bg-[#FFF3CD]')} onClick={() => { setSelectedProduct(row); setActiveRow(index); }}><td className={'!w-12 !px-1.5 !text-center'}>{index + 1}</td><td>{/* ONE STOCK COLUMN, two ticks. They were two columns headed Stock Issue and Stock Addition, which read as two unrelated settings when they are one question with two answers - and the pair is already exclusive, so ticking Add clears Issue. Nothing about that changed here; this is the same two checkboxes and the same handler under one heading. The click guard moves to the wrapper so it still covers both, and now the labels too - a label click must tick the box, not select the row behind it. */}<span className="flex items-center justify-center gap-3" onClick={(e) => e.stopPropagation()}><label className={'flex items-center gap-1 leading-none ' + (stockAdjustable(row) ? 'cursor-pointer' : 'cursor-not-allowed opacity-40')} title={!canAdjustStock ? 'Stock adjustment requires Adjust Stock permission' : (stockAdjustable(row) ? undefined : 'Stock - / + is for Fabrics and Plain Fabrics only')}><input type="checkbox" disabled={!stockAdjustable(row)} checked={!!row.stockIssue} onChange={(e) => setStockFlag(index, 'stockIssue', e.target.checked)} /></label><button type="button" className={'-ml-2 inline-flex items-center text-danger ' + (stockAdjustable(row) ? 'cursor-pointer' : 'cursor-not-allowed opacity-40')} disabled={!stockAdjustable(row) || Number(row.qty || 0) <= 0.25} title="Subtract 0.25 from Qty" aria-label="Subtract 0.25 from quantity" onClick={() => { const next = roundStepQty(Number(row.qty || 0) - 0.25, 2); const val = (next < 0.25 ? 0.25 : next).toFixed(2); updateItem(index, 'qty', val); reportStockPress(row, row.qty, val); }}><Icon name="minus" size={14} stroke={2.5} /></button><label className={'flex items-center gap-1 leading-none ' + (stockAdjustable(row) ? 'cursor-pointer' : 'cursor-not-allowed opacity-40')} title={stockAdjustable(row) ? undefined : 'Stock - / + is for Fabrics and Plain Fabrics only'}><input type="checkbox" disabled={!stockAdjustable(row)} checked={!!row.stockAddition} onChange={(e) => setStockFlag(index, 'stockAddition', e.target.checked)} /></label><button type="button" className={'-ml-2 inline-flex items-center text-okgreen ' + (stockAdjustable(row) ? 'cursor-pointer' : 'cursor-not-allowed opacity-40')} disabled={!stockAdjustable(row)} title="Add 0.25 to Qty" aria-label="Add 0.25 to quantity" onClick={() => { const val = roundStepQty(Number(row.qty || 0) + 0.25, 2).toFixed(2); updateItem(index, 'qty', val); reportStockPress(row, row.qty, val); }}><Icon name="plus" size={14} stroke={2.5} /></button></span></td><td className={row.isReturn ? '!text-danger font-semibold' : undefined}>{row.barcode || row.barcodeNo || '-'}</td><td>{row.description || row.printDescription || row.name || '-'}</td><td>{row.itemCode || (row.code && row.code !== (row.description || row.printDescription || row.name || '') ? row.code : '') || '-'}</td><td>{row.hsn}</td><td>{gstPct(row.gst)}</td><td>{(() => { const cfg = posQtyConfig(row); const closing = row.closing; const known = closing !== undefined && closing !== null; const numQty = Number(row.qty || 0); const over = !row.isReturn && known && numQty > Number(closing); const atMin = numQty <= cfg.min; return (<div className="flex flex-col items-center gap-1" onClick={(e) => e.stopPropagation()}><div className="flex items-center justify-center gap-1"><button type="button" aria-label="Decrease quantity" title={atMin ? `Minimum quantity is ${cfg.min} ${cfg.unit}` : `Decrease by ${cfg.step} ${cfg.unit}`} className="inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded border border-[#dc2626] bg-[#dc2626] text-[15px] font-bold leading-none text-white transition-colors hover:border-[#b91c1c] hover:bg-[#b91c1c] active:bg-[#991b1b] focus:outline-none focus:ring-2 focus:ring-red-400 disabled:cursor-not-allowed disabled:border-[#f87171] disabled:bg-[#f87171] disabled:opacity-60" disabled={atMin} onClick={() => updateItem(index, 'qty', stepPosQty(row.qty, -1, row))}>−</button><input data-qty-row={index} className={'f-input w-16 text-center' + (over ? ' border-[#d97706] bg-[#fffbeb] font-semibold text-[#92400e]' : '')} /* MTR lines take decimals - 0.25, 0.50, 12.75; a text box with the decimal keypad, filtered below */ type={cfg.allowDecimal ? 'text' : 'number'} inputMode={cfg.allowDecimal ? 'decimal' : undefined} min={String(cfg.min)} step={String(cfg.step)} value={row.qty} onWheel={(e) => e.currentTarget.blur()} onFocus={(e) => e.target.select()} onBlur={() => { if (String(row.qty ?? '').trim() === '' || !(Number(row.qty) > 0)) updateItem(index, 'qty', fallbackPosQty(row)); }} /* Enter finishes the quantity and hands the cursor back to the scan box for the next barcode. A box left empty falls back to 1 so a line cannot bill at zero. */ onKeyDown={(e) => { if (e.key !== 'Enter') return; e.preventDefault(); if (String(row.qty ?? '').trim() === '' || !(Number(row.qty) > 0)) updateItem(index, 'qty', fallbackPosQty(row)); scanRef.current?.focus(); }} /* Manual entry allows any positive qty (including > closing ERP stock for physically verified stock) without negative values. */ onChange={(e) => { const v = e.target.value; if (cfg.allowDecimal) { if (/^\d*\.?\d{0,2}$/.test(v)) updateItem(index, 'qty', v.startsWith('.') ? '0' + v : v); return; } updateItem(index, 'qty', v === '' ? '' : (Number(v) < 1 ? 1 : v)); }} /><button type="button" aria-label="Increase quantity" title={`Increase by ${cfg.step} ${cfg.unit}`} className="inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded border border-[#16a34a] bg-[#16a34a] text-[15px] font-bold leading-none text-white transition-colors hover:border-[#15803d] hover:bg-[#15803d] active:bg-[#166534] focus:outline-none focus:ring-2 focus:ring-green-400" onClick={() => updateItem(index, 'qty', stepPosQty(row.qty, 1, row))}>+</button></div><span className="text-[11px] text-inkmuted">{known ? `Closing: ${closing} ` : ''}{cfg.unit}</span>{over && (<span role="status" className="max-w-[175px] rounded bg-[#fef3c7] px-1.5 py-0.5 text-center text-[10px] font-medium leading-tight text-[#92400e]">⚠ Billing quantity exceeds ERP closing stock. Please verify physical stock.</span>)}</div>); })()}</td><td><input className="f-input w-full min-w-0" type="number" min="0" step="1" value={row.rsp === '' ? '' : Math.trunc(Number(row.rsp || 0))} onWheel={(e) => e.currentTarget.blur()} /* whole rupees - anything after the point is dropped as it is typed */ onChange={(e) => { const v = e.target.value; updateItem(index, 'rsp', v === '' ? '' : Math.max(0, Math.trunc(Number(v)))); }} /></td><td><input className="f-input w-full min-w-0 disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="number" min="0" max="100" step="1" disabled={discountLocked} title={discountLocked ? 'Discount requires an authorized role' : undefined} value={row.discountPct === '' ? '' : Math.trunc(Number(row.discountPct || 0))} onWheel={(e) => e.currentTarget.blur()} /* a discount over 100% turns the line NEGATIVE - the bill then pays the customer. Clamped here as well as with max= because max only stops the spinner, not typing or pasting. */ onChange={(e) => { const v = e.target.value; updateItem(index, 'discountPct', v === '' ? '' : Math.min(100, Math.max(0, Math.trunc(Number(v))))); }} /></td><td>{money(row.discountAmount)}</td><td className={row.isReturn ? '!text-danger font-semibold' : undefined}>{money(row.lineTotal)}</td>{canReadSalesPerson && <td><select className="f-input min-w-35" value={row.salesPerson || ''} onChange={(e) => { updateItem(index, 'salesPerson', e.target.value); /* the row's pick shows at the top too (user, 21-10-2026) */ if (e.target.value) setSalesPerson(e.target.value); }}><option value="">Select...</option>{salesPeople.map((person) => <option key={person.value} value={person.value}>{person.label}</option>)}</select></td>}<td onMouseEnter={() => row.image && setPreviewImage({ src: row.image, alt: row.name, hover: true })} onMouseLeave={() => setPreviewImage((p) => (p && p.hover ? null : p))}><ProductImage src={row.image} alt={row.name} size={56} onOpen={() => { setSelectedProduct(row); setPreviewImage({ src: row.image, alt: row.name, hover: false }); }} /></td><td><button type="button" className="act-btn bg-danger" onClick={(e) => { e.stopPropagation(); setItems((current) => current.filter((_, itemIndex) => itemIndex !== index)); setActiveRow((a) => (a === null || a === index ? null : a > index ? a - 1 : a)); if (selectedProduct?.itemId === row.itemId) setSelectedProduct(null); }}><Icon name="x" size={12} /></button></td></tr>)}</tbody></table></div>
      
// // //       <div className="border-t border-line px-4 pt-2">{/* TWO SIDES: the bill totals and the discount / shipping boxes on the LEFT, loyalty on the RIGHT */}<div className="flex flex-col gap-4 md:flex-row md:items-start"><div className="min-w-0 flex-1"><div className="grid grid-cols-2 gap-2 text-[13px] md:grid-cols-6"><div><div className="text-cell">Qty</div><div>{qty}{rows.length > 0 && <span className="ml-2 text-[12px] text-inkmuted">(Pcs {qtyPc} · Mtrs {qtyMtr})</span>}</div></div><div><div className="text-cell">Bill Value</div><div>{money(rows.reduce((sum, row) => sum + (row.isReturn ? -1 : 1) * Number(row.rsp || 0) * Number(row.qty || 0), 0))}</div></div><div><div className="text-cell">Total Discount</div><div>{money(rows.reduce((sum, row) => sum + row.discountAmount, 0))}</div></div><div><div className="text-cell">Sub Total</div><div>{money(billValue)}</div></div>
      
      
// // //       {/* sagar */}
// // //       {/* <div><div className="text-cell">Tax</div><div>{money(tax)}</div></div> */}
      
// // //       {/* new code without tax add on top of bill value */}
// // //       <div><div className="text-cell">Taxable Amt</div><div>{money(taxableAmount)}</div><div className="text-[11px] text-danger">Tax: {money(tax)} (inclusive)</div></div>
      
// // //       <div><div className="text-cell">Net Amount</div><div className="font-bold text-danger">{money(netAmount)}</div></div></div><div className="mt-2 grid grid-cols-2 gap-2 text-[13px] md:grid-cols-6"><div><div className="text-cell">Line Wise Discount %</div><input className="f-input disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="number" min="0" max="100" step="0.01" disabled={discountLocked} title={discountLocked ? 'Discount requires an authorized role' : undefined} value={lineDiscPct} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => applyLineDiscountPct(e.target.value)} /></div><div><div className="text-cell">Line Wise Discount Amt</div><input className="f-input disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="number" min="0" step="0.01" disabled={discountLocked} title={discountLocked ? 'Discount requires an authorized role' : undefined} value={lineDiscAmt} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => applyLineDiscountAmt(e.target.value)} /></div><div className="flex items-center gap-2"><span className="text-cell">Shipping</span><button type="button" className="font-semibold text-brand underline" onClick={() => { setShippingDraft(String(shipping || 0)); setShowShipping(true); }}>( + ) {money(shipping)}</button></div></div></div><div className="shrink-0 md:w-[420px]">{/* LOYALTY, on the right-hand side of the footer, beside the bill
// // //               totals rather than in a row beneath them.

// // //               Renders only where loyalty is switched on for the business, so a
// // //               till that has never configured it looks exactly as it did. */}
// // //           {loyalty && canReadCustomer && (
// // //             <div className="text-[12.5px] md:text-right">
// // //               {customer === 'walkin' ? (
// // //                 /* Nobody to credit. Said plainly rather than hidden, so the
// // //                    cashier knows the points are there to be had if they name
// // //                    the customer before taking the money. */
// // //                 <span className="text-inkmuted">Select a customer to earn or redeem points.</span>
// // //               ) : !loyaltyEligible ? (
// // //                 <div className="inline-flex items-center gap-1.5 rounded-md border border-[#f8cfcc] bg-[#fdeeed] px-2.5 py-1 text-[12px] font-semibold text-[#c5302a]">
// // //                   <Icon name="x" size={13} stroke={2.2} />
// // //                   <span>{loyalty.reason || 'Loyalty Points Not Applicable for This Customer Type'}</span>
// // //                 </div>
// // //               ) : (
// // //                 <>
// // //                   <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-0.5">
// // //                     <span className="text-inkmuted">
// // //                       {loyalty.name} - Balance: <b className="text-ink">{loyalty.balance} pts</b>
// // //                       {Number(loyalty.balanceValue || 0) > 0 && ' (' + money(loyalty.balanceValue) + ')'}
// // //                     </span>
// // //                     {/* available now vs pending - under "Redeem From Next
// // //                         Day" today's earnings sit out of the redeemable figure
// // //                         until the business's next day */}
// // //                     {loyalty.redeemablePoints != null && Number(loyalty.redeemablePoints) !== Number(loyalty.balance) && (
// // //                       <span className="text-inkmuted">
// // //                         Redeemable: <b className="text-ink">{loyalty.redeemablePoints} pts</b>
// // //                       </span>
// // //                     )}
// // //                     {Number(loyalty.todayLockedPoints || 0) > 0 && (
// // //                       <span className="text-warnyellow">
// // //                         {loyalty.todayLockedPoints} pts pending - available from tomorrow
// // //                       </span>
// // //                     )}
// // //                     {earnPreview > 0 && (
// // //                       <span className="text-okgreen">Earns {earnPreview} pts on this bill</span>
// // //                     )}
// // //                     {/* the sum spelled out, so the closing figure can be
// // //                         checked rather than taken on trust */}
// // //                     <span className="text-inkmuted">
// // //                       After bill: {loyalty.balance}
// // //                       {redeemPoints > 0 && ' - ' + redeemPoints}
// // //                       {earnPreview > 0 && ' + ' + earnPreview}
// // //                       {' = '}<b className="text-ink">{balanceAfterBill} pts</b>
// // //                     </span>
// // //                   </div>

// // //                   <div className="mt-1 flex flex-wrap items-center justify-end gap-2">
// // //                     {maxRedeem > 0 ? (
// // //                       <>
// // //                         <span className="text-cell">Redeem Pts</span>
// // //                         <input
// // //                           className="f-input h-7 w-20 py-0 text-center"
// // //                           type="number"
// // //                           min="0"
// // //                           max={maxRedeem}
// // //                           value={redeemPoints || ''}
// // //                           onWheel={(e) => e.currentTarget.blur()}
// // //                           /* clamped here as well as with max=, which only
// // //                              limits the spinner - typing or pasting walks
// // //                              straight past it */
// // //                           onChange={(e) => {
// // //                             const v = Math.floor(Number(e.target.value) || 0);
// // //                             setRedeemPoints(Math.min(maxRedeem, Math.max(0, v)));
// // //                           }}
// // //                         />
// // //                         {redeemAmount > 0 && (
// // //                           <span className="font-semibold text-okgreen">- {money(redeemAmount)}</span>
// // //                         )}
// // //                         <span className="text-inkmuted">(max {maxRedeem})</span>
// // //                         <button
// // //                           type="button"
// // //                           className="btn h-7 px-2 text-[12px]"
// // //                           onClick={() => setRedeemPoints(maxRedeem)}
// // //                         >
// // //                           Use all
// // //                         </button>
// // //                       </>
// // //                     ) : (
// // //                       <span className="text-inkmuted">{loyalty.reason || 'Nothing to redeem on this bill.'}</span>
// // //                     )}
// // //                   </div>
// // //                 </>
// // //               )}
// // //             </div>
// // //           )}</div></div></div>
// // //       <div className="mt-2 flex flex-wrap items-center gap-3 bg-[#eef1f7] px-4 py-3"><button type="button" className="btn bg-[#17a2b8] text-white disabled:opacity-50" disabled={holding} onClick={holdBill}><Icon name="register" size={14} /> {holding ? 'Holding...' : 'Hold'}</button><button type="button" className="btn bg-[#6b7280] text-white disabled:opacity-50" disabled={!holds.length} onClick={() => setShowHolds(true)}><Icon name="register" size={14} /> Held ({holds.length})</button><button type="button" className="btn bg-[#2563a9] text-white" onClick={openPay}><Icon name="register" size={14} /> Multiple Pay</button><span className="text-[15px] font-bold">Total Payable: <span className="text-okgreen">{money(payableAfterPoints)}</span>{redeemAmount > 0 && <span className="ml-2 text-[12px] font-normal text-inkmuted">(net {money(netAmount)} - loyalty {money(redeemAmount)})</span>}</span><button type="button" className="btn bg-[#f2a19b] text-white" onClick={clearTill}><Icon name="x" size={14} /> Clear Screen</button><span className="flex-1" /><button type="button" className="btn btn-primary" onClick={() => router.push('/admin/transaction/sell/pos')}>Recent Transactions</button></div>
// // //       {showMultiplePay && <MultiplePayDialog totalItems={qty} /* WHAT IS LEFT TO COLLECT, not the value of the goods. Redeemed points are a payment the server adds on top of whatever is taken here (see app/api/sell-pos/route.js), so handing this the full figure would have the cashier collect 1000 in cash on a 1000 bill already part-settled by 300 points - and the customer would pay 1300. */ totalPayable={payableAfterPoints} initialPayments={editId ? (editMeta?.payments || []) : []} initialSellNote={editId ? (editMeta?.sellNote || '') : ''} initialStaffNote={editId ? (editMeta?.staffNote || '') : ''} initialSalesChannel={editId ? (editMeta?.salesChannel || '') : ''} onClose={() => setShowMultiplePay(false)} onSubmit={submitPayment} saving={submitting} />}

// // //       {showReturnModal && editId && (
// // //         <PosInvoiceReturnModal
// // //           invoiceId={editId}
// // //           business={business}
// // //           location={location}
// // //           finYear={finYear}
// // //           initialBarcode={activeRow !== null ? (items[activeRow]?.barcodeNo || items[activeRow]?.barcode || '') : ''}
// // //           startAsExchange={returnModalExchangeHint}
// // //           onClose={() => setShowReturnModal(false)}
// // //           onReturnCompleted={(result) => {
// // //             reloadEditMeta(editId);
// // //             setMsg(`Return processed: Credit Note ${result.invoiceNo} (${money(result.refundAmount)}). Stock restored.`);
// // //           }}
// // //           onStartExchange={({ invoice, selectedLines, reason }) => {
// // //             setShowReturnModal(false);
// // //             setEditMeta(null);
// // //             setIsExchange(true);
// // //             setExchangeInvoiceId(invoice._id);
// // //             setExchangeParentNo(invoice.invoiceNo || '');
// // //             setExchangeReturnId('');
// // //             setExchangeReturnNo('');
// // //             setExchangeReason(reason || 'Exchange');
// // //             setSaleDate(new Date().toISOString().slice(0, 10));
// // //             const nextReturnItems = selectedLines.map((l) => ({
// // //               itemId: l.itemId || l.barcodeNo,
// // //               barcodeNo: l.barcodeNo,
// // //               barcode: l.barcodeNo,
// // //               code: l.itemCode || '',
// // //               itemCode: l.itemCode || '',
// // //               name: l.itemName || l.description || l.itemCode || '',
// // //               itemName: l.itemName || '',
// // //               description: l.description || l.itemName || '',
// // //               hsn: l.hsn || '',
// // //               gst: Number(l.gst || 0),
// // //               uom: l.uom || '',
// // //               uomType: l.uomType || '',
// // //               qty: Number(l.returnQty),
// // //               closing: Number(l.availableQty ?? l.soldQty ?? l.returnQty),
// // //               rsp: Number(l.rsp ?? l.rate ?? 0),
// // //               rate: Number(l.rate ?? l.rsp ?? 0),
// // //               discountPct: Number(l.discountPct || 0),
// // //               salesPerson: canReadSalesPerson ? (l.salesPerson || salesPerson || '') : '',
// // //               image: l.image || '',
// // //               isReturn: true,
// // //             }));
// // //             scannedRef.current = [];
// // //             setItems(nextReturnItems);
// // //             setActiveRow(null);
// // //             setSelectedProduct(nextReturnItems[0] || null);
// // //             const qs = new URLSearchParams({
// // //               business: business || '',
// // //               location: location || '',
// // //               finYear: finYear || '',
// // //             });
// // //             router.replace(`/admin/pos/add?${qs}`);
// // //             setMsg(`Exchange started for ${invoice.invoiceNo}. Scan new replacement products and submit payment to save the new exchange invoice.`);
// // //             scanRef.current?.focus();
// // //           }}
// // //         />
// // //       )}

// // //       {/* Add Shipping Charge. Save commits the draft onto the bill; closing or
// // //           clicking the backdrop leaves the previous charge untouched. */}
// // //       {/* Which past sale is this piece coming back from? Opened by scanning in
// // //           exchange mode; picking a row runs the return scan against that sale. */}
// // //       {exchangePick && (
// // //         <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/40 p-4 pt-20" onClick={() => setExchangePick(null)}>
// // //           <div className="w-full max-w-3xl rounded-lg bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
// // //             <div className="flex items-center justify-between border-b border-line px-4 py-3">
// // //               <h2 className="text-[15px] font-semibold">Recent sales of {exchangePick.code}</h2>
// // //               <button type="button" aria-label="Close" className="flex h-7 w-7 items-center justify-center rounded-full bg-danger text-white" onClick={() => setExchangePick(null)}><Icon name="x" size={14} /></button>
// // //             </div>
// // //             <div className="max-h-[60vh] overflow-y-auto p-4">
// // //               <table className="dt">
// // //                 <thead><tr>{['', 'Invoice No', 'Date', 'Customer', 'Item', 'Qty', 'Amount'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
// // //                 <tbody>
// // //                   {exchangePick.rows.map((row) => (
// // //                     <tr key={row._id}>
// // //                       <td>
// // //                         <button type="button" className="btn btn-primary px-2 py-1 disabled:opacity-50" disabled={exchangeBusy} onClick={() => takeExchangePick(row)}>
// // //                           {exchangeBusy ? 'Working...' : 'Select'}
// // //                         </button>
// // //                       </td>
// // //                       <td className="font-semibold">{row.invoiceNo || '-'}</td>
// // //                       <td>{row.date ? new Date(row.date).toLocaleDateString('en-GB') : '-'}</td>
// // //                       <td>{row.customerName}</td>
// // //                       <td>{row.itemName || row.itemCode || '-'}</td>
// // //                       <td>{row.qty}</td>
// // //                       <td>{money(row.netAmount)}</td>
// // //                     </tr>
// // //                   ))}
// // //                 </tbody>
// // //               </table>
// // //             </div>
// // //           </div>
// // //         </div>
// // //       )}

// // //       {showHolds && (
// // //         <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/40 p-4 pt-20" onClick={() => setShowHolds(false)}>
// // //           <div className="w-full max-w-3xl rounded-lg bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
// // //             <div className="flex items-center justify-between border-b border-line px-4 py-3">
// // //               <h2 className="text-[15px] font-semibold">Held Bills</h2>
// // //               <button type="button" aria-label="Close" className="flex h-7 w-7 items-center justify-center rounded-full bg-danger text-white" onClick={() => setShowHolds(false)}><Icon name="x" size={14} /></button>
// // //             </div>
// // //             <div className="max-h-[60vh] overflow-y-auto p-4">
// // //               <table className="dt">
// // //                 <thead><tr>{['Held At', 'Customer', 'Items', 'Amount', 'Held By', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
// // //                 <tbody>
// // //                   {holds.length === 0
// // //                     ? <tr><td colSpan="6" className="dt-empty">No held bills</td></tr>
// // //                     : holds.map((h) => (
// // //                       <tr key={h._id}>
// // //                         <td>{h.holdNo}</td>
// // //                         <td>{h.customerName || 'Walk-in Customer'}</td>
// // //                         <td>{h.totalQty}</td>
// // //                         <td>{money(h.totalAmount)}</td>
// // //                         <td>{h.createdBy}</td>
// // //                         <td>
// // //                           <button type="button" className="btn btn-primary px-2 py-1" onClick={() => resumeHold(h._id)}>Resume</button>
// // //                           <button type="button" className="act-btn ml-2 bg-danger" title="Discard" onClick={() => discardHold(h._id)}><Icon name="x" size={12} /></button>
// // //                         </td>
// // //                       </tr>
// // //                     ))}
// // //                 </tbody>
// // //               </table>
// // //             </div>
// // //           </div>
// // //         </div>
// // //       )}

// // //       {showShipping && (
// // //         <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/40 p-4 pt-24" onClick={() => setShowShipping(false)}>
// // //           <div className="w-full max-w-2xl rounded-lg bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
// // //             <div className="flex items-center justify-between border-b border-line px-4 py-3">
// // //               <h2 className="text-[15px] font-semibold">Add Shipping Charge</h2>
// // //               <button type="button" aria-label="Close" className="flex h-7 w-7 items-center justify-center rounded-full bg-danger text-white" onClick={() => setShowShipping(false)}><Icon name="x" size={14} /></button>
// // //             </div>
// // //             <div className="flex items-center gap-2 p-4">
// // //               <input
// // //                 className="f-input flex-1"
// // //                 type="number"
// // //                 min="0"
// // //                 step="0.01"
// // //                 autoFocus
// // //                 value={shippingDraft}
// // //                 onWheel={(e) => e.currentTarget.blur()}
// // //                 onChange={(e) => setShippingDraft(e.target.value)}
// // //                 onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setShipping(Math.max(0, Number(shippingDraft || 0) || 0)); setShowShipping(false); } }}
// // //               />
// // //               <button type="button" className="btn btn-primary" onClick={() => { setShipping(Math.max(0, Number(shippingDraft || 0) || 0)); setShowShipping(false); }}>Save</button>
// // //             </div>
// // //           </div>
// // //         </div>
// // //       )}
// // //       {showCustomerForm && canCreateCustomer && (
// // //         <CustomerForm
// // //           values={customerForm}
// // //           setValues={setCustomerForm}
// // //           typeOptions={customerTypes}
// // //           typeLocked={false}
// // //           onClose={closeCustomerForm}
// // //           onSave={saveCustomer}
// // //           saving={savingCustomer}
// // //           error={customerFormError}
// // //           existingMatch={existingCustomerMatch}
// // //           onUseExisting={useExistingCustomer}
// // //         />
// // //       )}
// // //     </div>
// // //   );
// // // }




// // 'use client';

// // import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
// // import { useRouter, useSearchParams } from 'next/navigation';
// // import Icon from '@/components/Icon';
// // import Field from '@/components/Field';
// // import MultiSelect from '@/components/MultiSelect';
// // import ProductImage from '@/components/ProductImage';
// // import { useScanner, useBarcodeLookup, useScanSound } from '@/components/useScanner';
// // import { useOptions } from '@/components/useOptions';
// // import { useScope } from '@/components/ScopeContext';
// // import MultiplePayDialog from '@/components/MultiplePayDialog';
// // import PosInvoiceReturnModal from '@/components/PosInvoiceReturnModal';
// // import SupplierImportPanel from '@/components/SupplierImportPanel';
// // import { uomTypeOf, posQtyConfig, stepPosQty, fallbackPosQty, roundStepQty } from '@/lib/barcodeUnits';
// // import { round2, roundRupee } from '@/lib/posRounding';

// // const PAYMENT_MODES = ['Cash', 'Credit', 'Export', 'COD'];
// // /* Kept in step with the same list in components/MultiplePayDialog.jsx,
// //    which is the one the dialog actually renders. */
// // const MULTI_PAYMENT_METHODS = ['Cash', 'UPI/Card', 'Bank Deposit'];
// // const CUSTOMER_DEFAULTS = {
// //   typeId: '', businessType: 'Un-Registered', gstNo: '', businessName: '', shortName: '',
// //   prefix: 'Mrs.', firstName: '', middleName: '', lastName: '', dob: '', gender: 'Female',
// //   billingAddressLine1: '', billingAddressLine2: '',
// //   /* the counter is in Bangalore, so that is the city nearly every walk-in customer gets.
// //      Stored exactly as /api/cities returns it - the picker's value IS the city name,
// //      and the list also holds 'Bangalore Urban' and 'Bangalore Rural', so the spelling has
// //      to match the plain one or the box would open blank. State and Country stay empty,
// //      exactly as they do when the city is picked by hand: only the Zip box fills those. */
// //   billingCity: 'Bangalore', billingState: '',
// //   billingCountry: '', billingDistrict: '', billingTaluk: '', billingZipCode: '',
// //   billingMobile: '', billingAlternateContactNumber: '', billingLandline: '', billingFax: '',
// //   billingEmail: '', billingEmail2: '', billingWebsiteUrl: '',
// //   additionalDetails: '',
// // };
// // /* A title that states the customer's gender fills the Gender box for the
// //    operator. Only the three that actually carry one are mapped: Dr., Prof.,
// //    CA, Sr., Fr. and M/s. say nothing about gender (M/s. is a firm), so
// //    choosing one of those leaves whatever the operator has already picked. */
// // const GENDER_FOR_PREFIX = { 'Mr.': 'Male', 'Mrs.': 'Female', 'Ms.': 'Female' };

// // /* The counter sells to walk-in shoppers far more often than to another
// //    branch, so the Type box opens on Retail rather than on whichever type
// //    happens to have been created first. Matched on the label because the ids
// //    are per business; falls back to the old behaviour when no type is named
// //    Retail. */
// // const retailFirst = (types) => (
// //   /* the stored "RETAIL" customer type displays as "E-COMM" (see
// //      lib/contactTypeLabels.js) - match either spelling so the Type box still
// //      opens on it */
// //   (types.find((t) => /^\s*(retail|e-comm)\s*$/i.test(String(t.label || ''))) || types[0] || {}).value || ''
// // );

// // const money = (value) => {
// //   const n = round2(value);
// //   return Number.isInteger(n) ? String(n) : n.toFixed(2);
// // };
// // /* GST is a PERCENTAGE, not money, so it keeps a real fraction (2.5) and
// //    loses only a pointless one (5, not 5.00) */
// // const gstPct = (value) => String(Math.round(Number(value || 0) * 100) / 100);
// // /* PCS or MTR for a bill line: its own uomType when the scan stored one,
// //    otherwise read off the free-text UOM by uomTypeOf() */
// // const unitLabel = (row) => {
// //   const stored = String(row.uomType || '').trim().toUpperCase();
// //   const kind = stored === 'PC' || stored === 'MTR' ? stored : uomTypeOf(row.uom);
// //   return kind === 'MTR' ? 'MTR' : 'PCS';
// // };
// // const customerLabel = (customer) => {
// //   const business = String(customer.businessName || '').trim();
// //   const person = [customer.firstName, customer.middleName, customer.lastName]
// //     .filter(Boolean).join(' ').trim();
// //   /* A REGISTERED customer is saved with its business name in both places -
// //      the master requires a first name and that dialog shows no Name box, so
// //      the business name stands in for it. Joining the two blindly printed
// //      "LABH FASHIONS LABH FASHIONS". Compared case-insensitively because the
// //      app upper-cases what it displays but stores what was typed. */
// //   const repeat = business && person.toLowerCase() === business.toLowerCase();
// //   const name = [business, repeat ? '' : person].filter(Boolean).join(' ').trim();
// //   return [name || 'Unnamed Customer', customer.billingMobile].filter(Boolean).join(' - ');
// // };

// // /* The read-only CustomerInfoPanel that used to live here has been replaced by
// //    components/CustomerProfilePanel.jsx, which shows the same master fields on
// //    its Details tab and adds the purchase and return history the counter
// //    actually asks for. */

// // /* Till calculator - the keypad popover the deployed POS has in its top bar.

// //    Deliberately NOT eval(). The display is operator-typed text, and eval would
// //    execute whatever ends up in it; this walks the tokens instead, so the worst a
// //    malformed entry can do is show "Error". Two passes give * and / precedence
// //    over + and -, which a plain left-to-right fold would get wrong (2+3*4=14,
// //    not 20). */
// // function calcEvaluate(expr) {
// //   const tokens = String(expr).match(/(\d+\.?\d*|[+\-*/])/g);
// //   if (!tokens || !tokens.length) return '';

// //   const pass1 = [];
// //   for (let i = 0; i < tokens.length; i += 1) {
// //     const t = tokens[i];
// //     if (t === '*' || t === '/') {
// //       const left = Number(pass1.pop());
// //       const right = Number(tokens[i + 1]);
// //       i += 1;
// //       pass1.push(t === '*' ? left * right : right === 0 ? NaN : left / right);
// //     } else {
// //       pass1.push(t);
// //     }
// //   }

// //   let acc = Number(pass1[0]);
// //   for (let i = 1; i < pass1.length; i += 2) {
// //     const n = Number(pass1[i + 1]);
// //     acc = pass1[i] === '+' ? acc + n : acc - n;
// //   }
// //   if (!Number.isFinite(acc)) return 'Error';
// //   return String(Math.round(acc * 1e6) / 1e6);
// // }

// // const CALC_KEYS = [
// //   ['C', '%', 'back', '/'],
// //   ['7', '8', '9', '*'],
// //   ['4', '5', '6', '-'],
// //   ['1', '2', '3', '+'],
// //   ['0', '.', '='],
// // ];

// // function Calculator({ onClose }) {
// //   const [expr, setExpr] = useState('');

// //   function press(key) {
// //     if (key === 'C') { setExpr(''); return; }
// //     if (key === 'back') { setExpr((e) => e.slice(0, -1)); return; }
// //     if (key === '=') { setExpr((e) => calcEvaluate(e)); return; }
// //     /* % reads as "of a hundred" on a till - 12% becomes 0.12 - rather than as
// //        a remainder operator, which is what a cashier reaching for it means. */
// //     if (key === '%') { setExpr((e) => (e ? String(Number(calcEvaluate(e)) / 100) : e)); return; }
// //     setExpr((e) => e + key);
// //   }

// //   const keyClass = (key) => {
// //     if (key === 'C') return 'bg-danger text-white';
// //     if (key === '=') return 'col-span-2 bg-okgreen text-white';
// //     if (['/', '*', '-', '+', '%', 'back'].includes(key)) return 'bg-[#6b7280] text-white';
// //     return 'bg-pillgrey text-ink';
// //   };

// //   return (
// //     <div className="absolute left-0 top-full z-[70] mt-1 w-64 rounded-lg border border-line bg-white p-3 shadow-pop" onClick={(e) => e.stopPropagation()}>
// //       <div className="mb-2 flex items-center justify-between">
// //         <span className="text-[13px] font-semibold">Calculator</span>
// //         <button type="button" aria-label="Close" onClick={onClose}><Icon name="x" size={14} /></button>
// //       </div>
// //       <input
// //         className="f-input mb-2 text-right text-[15px]"
// //         value={expr}
// //         onChange={(e) => setExpr(e.target.value.replace(/[^0-9.+\-*/]/g, ''))}
// //         onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); press('='); } }}
// //       />
// //       <div className="grid grid-cols-4 gap-1.5">
// //         {CALC_KEYS.flat().map((key) => (
// //           <button
// //             key={key}
// //             type="button"
// //             className={'h-9 rounded text-[14px] font-semibold ' + keyClass(key)}
// //             onClick={() => press(key)}
// //           >
// //             {key === 'back' ? '⌫' : key}
// //           </button>
// //         ))}
// //       </div>
// //     </div>
// //   );
// // }

// // /* The rest of the billing block, in the order the Customers page shows it.
// //    City, Zip and Mobile are rendered separately above because they are not
// //    plain text boxes - City is the searchable picker and Zip auto-fills the
// //    address fields. */
// // /* State, Country, District, Taluk and Fax are deliberately NOT here: the
// //    counter does not type them, so the boxes only lengthened the dialog. Nor is
// //    Landline, for the same reason.

// //    They are hidden, not removed. Each one stays in CUSTOMER_DEFAULTS and is
// //    still submitted, and the Zip Code box still fills state / country /
// //    district / taluk from the pincode exactly as before - it just does it out
// //    of sight now. The full Customer master screen still shows all of them, so
// //    nothing is lost from a record created here. */
// // const BILLING_ROWS = [
// //   ['billingAddressLine1', 'Address Line 1'],
// //   ['billingAddressLine2', 'Address Line 2'],
// //   ['billingAlternateContactNumber', 'Alternate Contact'],
// //   ['billingEmail', 'Email'],
// //   ['billingEmail2', 'Email 2'],
// //   ['billingWebsiteUrl', 'Website URL'],
// // ];

// // /* Names for the boxes the import can fill, used by the Excel preview table so
// //    it can say "City" rather than "billingCity". Only the keys the panel is able
// //    to produce need an entry. */
// // const IMPORT_LABELS = {
// //   gstNo: 'GST No', businessName: 'Business Name', shortName: 'Short Name',
// //   businessType: 'Business Type', firstName: 'Name',
// //   billingAddressLine1: 'Address Line 1', billingAddressLine2: 'Address Line 2',
// //   billingCity: 'City', billingDistrict: 'District', billingState: 'State',
// //   billingTaluk: 'Taluk', billingZipCode: 'Pin Code', billingCountry: 'Country',
// //   billingMobile: 'Mobile', billingAlternateContactNumber: 'Alternate Contact',
// //   billingLandline: 'Landline', billingFax: 'Fax',
// //   billingEmail: 'Email', billingEmail2: 'Email 2', billingWebsiteUrl: 'Website URL',
// // };

// // /* The panel is written against the SUPPLIER form, which has boxes this dialog
// //    does not, so what it hands back is translated before it is applied.

// //    Two things have to happen, and both are about not writing a value the form
// //    cannot show:

// //    1. UNKNOWN KEYS ARE DROPPED. The panel fills pan, gstRegDate, gstType and
// //       half a dozen other GST fields that only the supplier master holds. The
// //       server would drop them anyway - QUICK_FIELDS in app/api/customer/route.js
// //       is a whitelist - but leaving them in the form's state means the dialog is
// //       carrying values it never shows and cannot save, which is how a field
// //       quietly goes missing later.

// //    2. BUSINESS TYPE IS RE-READ. The panel maps the portal's Constitution of
// //       Business to the supplier dropdown's options - Proprietorship, LLP,
// //       Private Limited and so on. THIS dialog offers two, Registered and
// //       Un-Registered, so any of those would leave a required select showing
// //       blank. A pasted GST result means the customer is registered by
// //       definition, so that is what it is set to; without a GSTIN the operator's
// //       own choice is left alone.

// //    Everything else passes through untouched - the billing block lines up key
// //    for key, including the four boxes this dialog hides but still submits. */
// // const translateImport = (patch, blank) => {
// //   const out = {};
// //   Object.entries(patch).forEach(([key, value]) => {
// //     if (!(key in blank)) return;
// //     out[key] = value;
// //   });
// //   if (out.businessType !== undefined) {
// //     delete out.businessType;
// //   }
// //   if (String(patch.gstNo || '').trim()) out.businessType = 'Registered';
// //   return out;
// // };

// // function CustomerForm({
// //   values, setValues, typeOptions, typeLocked = false, onClose, onSave, saving,
// //   error = '', existingMatch = null, onUseExisting,
// // }) {
// //   const set = (key, value) => setValues((current) => ({ ...current, [key]: value }));
// //   const text = (key, label, required) => (
// //     <label className="f-label" key={key}>{label}
// //       <input className="f-input" value={values[key] || ''} required={required}
// //         onChange={(e) => set(key, e.target.value)} />
// //     </label>
// //   );

// //   return (
// //     <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/40 p-4">
// //       <form className="my-4 w-full max-w-4xl rounded bg-white p-4 shadow-xl" onSubmit={onSave}>
// //         <div className="mb-3 flex items-center justify-between border-b border-line pb-2">
// //           <h2 className="text-[15px] font-semibold">Add Customer</h2>
// //           <button type="button" aria-label="Close" onClick={onClose}><Icon name="x" size={18} /></button>
// //         </div>

// //         {error && (
// //           <div className="flash flash-err mb-3 flex flex-wrap items-center justify-between gap-2">
// //             <span>{error}</span>
// //             {existingMatch && onUseExisting && (
// //               <button
// //                 type="button"
// //                 className="btn btn-primary h-7 px-2.5 text-[12px]"
// //                 onClick={() => onUseExisting(existingMatch)}
// //               >
// //                 Use Existing ({customerLabel(existingMatch)})
// //               </button>
// //             )}
// //           </div>
// //         )}

// //         {/* SAME PANEL AS THE SUPPLIER FORM, not a copy of it - one GST parser
// //             and one Excel reader, so a fix to either reaches both screens.

// //             Every control inside it is type="button", which matters here in a
// //             way it does not on the supplier page: this dialog IS a form, and a
// //             bare button would submit the customer instead of opening the
// //             importer. Its own modals sit at z-[80], above this dialog's
// //             z-[60], so the paste box is not trapped behind it. */}
// //         <SupplierImportPanel
// //           subject="Customer"
// //           data={values}
// //           labels={IMPORT_LABELS}
// //           onApply={(patch) => setValues((current) => ({
// //             ...current,
// //             ...translateImport(patch, CUSTOMER_DEFAULTS),
// //           }))}
// //         />

// //         <div className="grid grid-cols-1 gap-x-4 gap-y-2 md:grid-cols-4">
// //           <label className="f-label">Type *<select className="f-input" value={values.typeId} onChange={(e) => set('typeId', e.target.value)} required disabled={typeLocked}>
// //             <option value="">Select...</option>{typeOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
// //           </select></label>
// //           <label className="f-label">Business Type *<select className="f-input" value={values.businessType} onChange={(e) => set('businessType', e.target.value)} required>
// //             <option>Registered</option><option>Un-Registered</option>
// //           </select></label>
// //           {/* GST NO and BUSINESS NAME belong to a REGISTERED customer, so they
// //               are shown only when Business Type says so. An un-registered
// //               walk-in has neither, and two boxes that can never be filled are
// //               two boxes in the way of a sale.

// //               Their values are NOT cleared here. Switching the dropdown is one
// //               click and easily a mis-click, and wiping an imported GSTIN and
// //               business name on the way past would mean pasting the portal
// //               result again; flipping back to Registered brings them straight
// //               back. What must not happen is SAVING them against a customer
// //               marked un-registered, and that is handled once at the point of
// //               save - see saveCustomer. */}
// //           {values.businessType === 'Registered' && text('gstNo', 'GST NO (ex: 22AAAAA0000A1Z5)')}
// //           {values.businessType === 'Registered' && text('businessName', 'Business Name *', true)}
// //           {/* Short Name is hidden, not removed - it stays in CUSTOMER_DEFAULTS
// //               and is still submitted, and the full Customer master screen still
// //               shows it. Same call as State / Country / District / Taluk / Fax
// //               below: the counter does not type it. */}
// //           {/* PREFIX and GENDER describe a PERSON. A registered customer is a
// //               business, so both are put away when Business Type says so - and
// //               dropped from what is saved, see saveCustomer. */}
// //           {values.businessType !== 'Registered' && <label className="f-label">Prefix<select className="f-input" value={values.prefix} onChange={(e) => {
// //             const next = e.target.value;
// //             /* one setValues, not set() twice: two calls in the same handler
// //                would each start from the same snapshot and the second would
// //                drop the first. */
// //             setValues((current) => ({
// //               ...current,
// //               prefix: next,
// //               gender: GENDER_FOR_PREFIX[next] || current.gender,
// //             }));
// //           }}>
// //             {/* <option>Mr.</option><option>Mrs.</option><option>Ms.</option><option>Dr.</option> */}
          
// //             <option>Mr.</option>
// //     <option>Mrs.</option>
// //     <option>Ms.</option>
// //     <option>Dr.</option>
// //     <option>Prof.</option>
// //     <option>CA</option>
// //     <option>Sr.</option>
// //     <option>Fr.</option>
// //     <option>M/s.</option>
// //           </select></label>}
// //           {/* ONE NAME BOX, not three. The counter is told a name - "Sagar
// //               Kumar" - and is not in a position to decide which part of it is a
// //               middle name; three boxes made that guess the operator's problem
// //               and slowed down a dialog that opens mid-sale.

// //               Everything typed goes into firstName, and middleName / lastName
// //               stay blank. Nothing downstream has to change for that: every
// //               place that shows a customer's name joins the three parts with a
// //               space and drops the empty ones - customerLabel above, the same
// //               composition in the Customer master and on the invoice - so a
// //               whole name in the first part reads back exactly as typed.

// //               They are still declared in CUSTOMER_DEFAULTS and still submitted,
// //               blank, because the Customer master screen keeps all three boxes
// //               and a record saved here has to open there without gaps. */}
// //           {/* NAME is who an UN-REGISTERED walk-in is. A registered customer is
// //               identified by its business - LABH FASHIONS, not the person at the
// //               counter - so the box is put away and Business Name above carries
// //               the required star instead. Exactly one identity field is asked
// //               for in either state, never none and never both. */}
// //           {values.businessType !== 'Registered' && text('firstName', 'Name *', true)}
// //           <label className="f-label">{/* a business was incorporated, not born - same field */}{values.businessType === 'Registered' ? 'Date of Incorporation' : 'DOB'}<input className="f-input" type="date" value={values.dob || ''} onChange={(e) => set('dob', e.target.value)} /></label>
// //           {values.businessType !== 'Registered' && <label className="f-label">Gender<select className="f-input" value={values.gender || ''} onChange={(e) => set('gender', e.target.value)}>
// //             <option value="">--Select Gender--</option><option>Male</option><option>Female</option><option>Other</option>
// //           </select></label>}
// //         </div>

// //         <div className="form-section-title mt-4 border-t border-line pt-3">Billing Details</div>
// //         <div className="grid grid-cols-1 gap-x-4 gap-y-2 md:grid-cols-4">
// //           {/* City and Zip keep their own field types: City is the searchable
// //               picker, and Zip auto-fills city / state / country / district /
// //               taluk, which is why it is not just another text box. */}
// //           <div><Field f={{ k: 'billingCity', label: 'City', type: 'city' }} value={values.billingCity} onChange={set} /></div>
// //           <div><Field f={{ k: 'billingZipCode', label: 'Pin Code', type: 'zip', fill: { city: 'billingCity', state: 'billingState', country: 'billingCountry', district: 'billingDistrict', taluk: 'billingTaluk' } }} value={values.billingZipCode} onChange={set} /></div>
// //           {text('billingMobile', 'Mobile *', true)}
// //           {BILLING_ROWS.map(([key, label]) => text(key, label))}
// //         </div>

// //         {/* Same free-text notes field as the full Customer form, where it sits
// //             below Shipping Details. This dialog has no shipping block, so it
// //             goes at the end. */}
// //         <div className="form-section-title mt-4 border-t border-line pt-3">Additional Details</div>
// //         <label className="f-label block">
// //           <textarea className="f-input f-textarea" value={values.additionalDetails || ''}
// //             placeholder="Any additional details about this customer"
// //             onChange={(e) => set('additionalDetails', e.target.value)} />
// //         </label>

// //         <div className="mt-4 flex justify-end gap-2">
// //           <button type="button" className="btn" onClick={onClose}>Cancel</button>
// //           <button className="btn btn-primary" disabled={saving}><Icon name="save" size={14} /> {saving ? 'Saving...' : 'Add Customer'}</button>
// //         </div>
// //       </form>
// //     </div>
// //   );
// // }

// // export default function PosTill() {
// //   const router = useRouter();
// //   const sp = useSearchParams();
// //   const { can, permsReady, isCompanyLocked, isLocationLocked, user } = useScope();
// //   /* Cashier accounts bill walk-in POS customers only: the Add Customer Type
// //      box is locked on the POS CUSTOMER contact type, and POST /api/customer
// //      refuses anything else from this role. */
// //   const isCashier = user?.role === 'Cashier';
// //   /* Cashiers bill at list price: the discount boxes stay VISIBLE but locked.
// //      POST/PUT /api/sell-pos reject discount values from this role server-side
// //      too, so the lock is presentation, not the enforcement. */
// //   const discountLocked = isCashier;
// //   const canReadSalesPerson = permsReady && can('/admin/staff-management/staff/salesperson', 'read');
// //   /* Cashiers bill walk-in customers, so the customer picker and the Add
// //      Customer dialog are part of the till for them even when the role has no
// //      Customer-master permission - POST /api/customer still pins their type
// //      to POS CUSTOMER server-side. */
// //   const canReadCustomer = permsReady && (isCashier || can('/admin/contact/customer', 'read'));
// //   const canCreateCustomer = canReadCustomer && (isCashier || can('/admin/contact/customer', 'create'));
// //   const canReadMasterStockReport = permsReady && can('/admin/report/master-stock-report', 'read');
// //   const canAdjustStock = permsReady && can('/admin/transaction/sell/pos', 'adjustStock');
// //   const canPosReturn = permsReady && can('/admin/transaction/sell/pos-return', 'create');
// //   const initialBusiness = sp.get('business') || '';
// //   const initialLocation = sp.get('location') || '';
// //   const finYear = sp.get('finYear') || '2026-2027';
// //   const exchangeReturnParam = sp.get('exchangeReturn') || '';
// //   /* ?invoice=<id> opens the till in EDIT mode for an existing POS bill -
// //      the list page's Edit action links here. Loaded once below; saving goes
// //      to PUT /api/sell-pos/<id> instead of creating a new invoice. */
// //   const editId = sp.get('invoice') || '';
// //   const [business, setBusiness] = useState(initialBusiness);
// //   const [businesses, setBusinesses] = useState([]);
// //   const [now, setNow] = useState(null);
// //   const [saleDate, setSaleDate] = useState('');
// //   const [locations, setLocations] = useState([]);
// //   const [location, setLocation] = useState(initialLocation);
// //   const [counters, setCounters] = useState([]);
// //   const [counter, setCounter] = useState('');
// //   /* Staff Management -> Sales Persons, via /api/options?ref=salesperson.
// //      Fetched ONLY when the role holds Sales Person read permission. */
// //   const { options: salesPeople } = useOptions(
// //     'salesperson',
// //     '',
// //     canReadSalesPerson && Boolean(business),
// //     { business, location },
// //   );

// //   const [salesPerson, setSalesPerson] = useState('');
// //   const [payMode, setPayMode] = useState('Cash');
// //   const [customerOptions, setCustomerOptions] = useState([{ value: 'walkin', label: 'Walk-in Customer' }]);
// //   const [customer, setCustomer] = useState('walkin');
// //   const [selectedCustomer, setSelectedCustomer] = useState(null);
// //   const [customerSearch, setCustomerSearch] = useState('');
// //   const [customerTypes, setCustomerTypes] = useState([]);
// //   /* The POS CUSTOMER contact type, matched on its label the same way the
// //      backend matches the stored name. Exact "POS CUSTOMER" wins over any
// //      other type that merely starts with POS. */
// //   const posCustomerType = useMemo(() => {
// //     const exact = customerTypes.find((o) => /^\s*pos\s*customer\s*$/i.test(String(o.label || '')));
// //     return exact || customerTypes.find((o) => /^\s*pos\b/i.test(String(o.label || ''))) || null;
// //   }, [customerTypes]);
// //   const posTypeId = posCustomerType?.value || '';
// //   const [showCustomerForm, setShowCustomerForm] = useState(false);
// //   const [customerForm, setCustomerForm] = useState(CUSTOMER_DEFAULTS);
// //   const [savingCustomer, setSavingCustomer] = useState(false);
// //   const [customerFormError, setCustomerFormError] = useState('');
// //   const [existingCustomerMatches, setExistingCustomerMatches] = useState([]);
// //   const [items, setItems] = useState([]);
// //   /* The highlighted bill line, by index. Arrow Up / Down moves THAT line up
// //      or down the bill - see the keyboard effect further down. Set by clicking
// //      a row, and to the newest line (index 0) whenever one is added. */
// //   const [activeRow, setActiveRow] = useState(null);
// //   const [itemSuggestions, setItemSuggestions] = useState([]);

// //   /* Line Wise Discount - the two footer boxes. Each applies ACROSS every line
// //      on the bill rather than storing a bill-level figure, which is what the
// //      "line wise" wording means: typing 10 here is the same as typing 10 into
// //      the Disc % column of every row.

// //      They are two ways of saying one thing, so setting either clears the other
// //      - leaving both filled would leave the operator no way to tell which one
// //      the lines actually took. */
// //   /* Shipping is entered through the "Add Shipping Charge" dialog and adds
// //      straight onto the net amount. Held as a committed value plus a draft so
// //      closing the dialog cancels rather than half-applies. */
// //   const [shipping, setShipping] = useState(0);
// //   const [shippingDraft, setShippingDraft] = useState('');
// //   const [showShipping, setShowShipping] = useState(false);
// //   const [lineDiscPct, setLineDiscPct] = useState('');
// //   const [lineDiscAmt, setLineDiscAmt] = useState('');

// //   function applyLineDiscountPct(value) {
// //     setLineDiscPct(value);
// //     setLineDiscAmt('');
// //     const pct = Math.max(0, Math.min(100, Number(value || 0) || 0));
// //     setItems((rows) => rows.map((row) => ({ ...row, discountPct: pct })));
// //   }

// //   /* An absolute amount is stored as the percentage that produces it, because
// //      every total on this screen is derived from discountPct (see `rows`). A
// //      line with no value to discount takes 0 rather than dividing by zero. */
// //   function applyLineDiscountAmt(value) {
// //     setLineDiscAmt(value);
// //     setLineDiscPct('');
// //     const amount = Math.max(0, Number(value || 0) || 0);
// //     setItems((rows) => rows.map((row) => {
// //       const gross = Number(row.rsp || 0) * Number(row.qty || 0);
// //       return { ...row, discountPct: gross > 0 ? Math.min(100, (amount / gross) * 100) : 0 };
// //     }));
// //   }
// //   const [selectedProduct, setSelectedProduct] = useState(null);
// //   const [previewImage, setPreviewImage] = useState(null);
// //   const [showMultiplePay, setShowMultiplePay] = useState(false);
// //   const [code, setCode] = useState('');
// //   const [msg, setMsg] = useState('');
// //   const [cashier, setCashier] = useState('');


// //   /* Held bills. Parked server-side (models/PosHold.js) rather than in
// //      localStorage so a hold survives a refresh or a crashed browser and can be
// //      picked up at another till on the same counter. */
// //   /* Exchange mode. Ticking it reveals the Invoice No box.

// //      ONLY THE FIRST line added afterwards is the return - that is the piece the
// //      customer is handing back against the invoice, so it is flagged isReturn,
// //      prints red and counts against the bill. Everything scanned after it is the
// //      replacement and behaves like a normal sale, so the net is
// //      "new goods minus returned goods" - the difference the customer actually
// //      pays. */
// //   const [showCalc, setShowCalc] = useState(false);
// //   const [isExchange, setIsExchange] = useState(false);
// //   /* The sale being exchanged against is CHOSEN, not typed: the operator scans
// //      the piece and picks which of its past sales it came from. */
// //   const [exchangePick, setExchangePick] = useState(null);   // { code, rows }
// //   const [exchangeBusy, setExchangeBusy] = useState(false);
// //   const scanRef = useRef(null);
// //   /* THE CASHIER'S OWN COUNTER (22-10-2026): set on Roles & Permissions ->
// //      Add User. When it is one of this location's counters it is picked for
// //      them and the dropdown is LOCKED on it - the cashier cannot change it
// //      (user, 22-10-2026). No assignment, or a location where their counter
// //      does not exist = the dropdown works as before. */
// //   const [assignedCounter, setAssignedCounter] = useState('');
// //   const counterChoices = counters;
// //   const counterLocked = Boolean(assignedCounter) && counters.some((c) => c.value === assignedCounter);
// //   useEffect(() => {
// //     if (counterLocked && counter !== assignedCounter) setCounter(assignedCounter);
// //   }, [counterLocked, assignedCounter, counter]);
// //   /* a bill save in flight - see submitPayment (user, 22-10-2026) */
// //   const submittingRef = useRef(false);
// //   const [submitting, setSubmitting] = useState(false);
// //   /* 'qty' | 'scan' | null - where the cursor should go once the row just
// //      added has been rendered. Cleared as soon as it has been honoured. */
// //   const [focusAfterAdd, setFocusAfterAdd] = useState(null);
// //   const [editMeta, setEditMeta] = useState(null);
// //   const [showReturnModal, setShowReturnModal] = useState(false);
// //   const [returnModalExchangeHint, setReturnModalExchangeHint] = useState(false);
// //   const [exchangeInvoiceId, setExchangeInvoiceId] = useState('');
// //   const [exchangeParentNo, setExchangeParentNo] = useState('');
// //   const [exchangeReturnId, setExchangeReturnId] = useState('');
// //   const [exchangeReturnNo, setExchangeReturnNo] = useState('');
// //   const [exchangeReason, setExchangeReason] = useState('Exchange');
// //   const [holds, setHolds] = useState([]);
// //   const [showHolds, setShowHolds] = useState(false);
// //   const [holding, setHolding] = useState(false);

// //   /* Scanner plumbing. intent SELL makes the server apply the till's rules -
// //      in stock, at THIS location, not already sold. */
// //   const beep = useScanSound();
// //   /* Runs after the new row is on screen - see setFocusAfterAdd above. Rows are
// //      newest-first, so the one just added is index 0. */
// //   useEffect(() => {
// //     if (!focusAfterAdd) return;
// //     if (focusAfterAdd === 'qty') document.querySelector('[data-qty-row="0"]')?.focus();
// //     else scanRef.current?.focus();
// //     setFocusAfterAdd(null);
// //   }, [focusAfterAdd, items]);

// //   /* Ticking Exchange puts the cursor in the scan box - the next thing the
// //      operator does is scan what is coming back. */
// //   useEffect(() => { if (isExchange) scanRef.current?.focus(); }, [isExchange]);

// //   /* A returned piece is SOLD, not in stock, so it cannot be scanned with the
// //      till's SELL rules - that is what produced "already sold". The return leg
// //      uses POS_RETURN, which requires the unit to be sold AND to have been sold
// //      on this very invoice. */
// //   const { lookup: lookupReturn } = useBarcodeLookup({
// //     business, location, intent: 'POS_RETURN', invoiceId: exchangeInvoiceId,
// //   });

// //   const { lookup: lookupBarcode, busy: scanBusy } = useBarcodeLookup({
// //     business, location, intent: 'SELL',
// //   });

// //   useEffect(() => {
// //     const current = new Date();
// //     setNow(current);
// //     setSaleDate(current.toISOString().slice(0, 10));
// //     const timer = setInterval(() => setNow(new Date()), 30000);
// //     return () => clearInterval(timer);
// //   }, []);

// //   /* Things that do not depend on the chosen business. */
// //   useEffect(() => {
// //     const json = (url) => fetch(url).then((r) => r.json());
// //     json('/api/auth/me').then((d) => {
// //       setCashier(d.user ? `${d.user.name} (Cashier)` : '');
// //       setAssignedCounter(d.user?.counterId || '');
// //     }).catch(() => {});
// //     json('/api/options?ref=business').then((d) => {
// //       const options = d.options || [];
// //       setBusinesses(options);
// //       if (!business) setBusiness(options.find((option) => option.isDefault)?.value || options[0]?.value || '');
// //     }).catch(() => {});
// //   }, []);

// //   /* Everything scoped to the chosen business.

// //      Held until `business` is actually set. It used to fire on the first render
// //      too, when business is still '' - and /api/options applies no business
// //      filter for an empty value, so that call came back with EVERY location in
// //      the database. Whichever of the two responses landed last won, which is why
// //      the picker showed all locations until the page was reloaded.

// //      `off` discards a response whose business is no longer the selected one, so
// //      a slow reply for the previous branch cannot overwrite the current list. */
// //   useEffect(() => {
// //     if (!business) { setLocations([]); setCustomerTypes([]); return undefined; }

// //     let off = false;
// //     const json = (url) => fetch(url, { cache: 'no-store' }).then((r) => r.json());

// //     json(`/api/options?ref=companylocations&business=${business}`).then((d) => {
// //       if (off) return;
// //       const options = d.options || [];
// //       setLocations(options);
// //       if (!location && options[0]) setLocation(options[0].value);
// //     }).catch(() => {});

// //     if (canReadCustomer) {
// //       json(`/api/options?ref=contact-type-customer&business=${business}`)
// //         .then((d) => { if (!off) setCustomerTypes(d?.options || []); })
// //         .catch(() => {});
// //     } else {
// //       setCustomerTypes([]);
// //     }

// //     return () => { off = true; };
// //   }, [business, canReadCustomer]);

// //   /* EDIT MODE - load the stored bill into the till once. Stored items keep
// //      the till's own row fields (the POST spread them through), so they map
// //      straight back; barcodeNo/itemName/rate are the server's canonical
// //      spellings and are aliased onto the names the grid reads. */
// //   const editLoadedRef = useRef(false);
// //   const reloadEditMeta = useCallback(async (id) => {
// //     if (!id) return;
// //     try {
// //       const r = await fetch(`/api/sell-pos/${id}`, { cache: 'no-store' });
// //       const d = await r.json();
// //       if (!d?.doc) return;
// //       const doc = d.doc;
// //       setEditMeta({
// //         invoiceNo: doc.invoiceNo || '',
// //         payments: Array.isArray(doc.payments) ? doc.payments : [],
// //         sellNote: doc.sellNote || '',
// //         staffNote: doc.staffNote || '',
// //         salesChannel: doc.salesChannel || '',
// //         returns: Array.isArray(doc.returns) ? doc.returns : [],
// //       });
// //     } catch { /* ignore reload failure */ }
// //   }, []);

// //   useEffect(() => {
// //     if (!editId || editLoadedRef.current) return;
// //     editLoadedRef.current = true;
// //     let off = false;
// //     fetch(`/api/sell-pos/${editId}`, { cache: 'no-store' })
// //       .then((r) => r.json())
// //       .then((d) => {
// //         if (off || !d?.doc) return;
// //         const doc = d.doc;
// //         setEditMeta({
// //           invoiceNo: doc.invoiceNo || '',
// //           payments: Array.isArray(doc.payments) ? doc.payments : [],
// //           sellNote: doc.sellNote || '',
// //           staffNote: doc.staffNote || '',
// //           salesChannel: doc.salesChannel || '',
// //           returns: Array.isArray(doc.returns) ? doc.returns : [],
// //         });
// //         setBusiness(String(doc.businessId || business));
// //         setLocation(String(doc.locationId || location));
// //         setSaleDate(doc.date ? String(doc.date).slice(0, 10) : saleDate);
// //         setCounter(doc.counterId ? String(doc.counterId) : '');
// //         setPayMode(doc.billingType || 'Cash');
// //         setShipping(Number(doc.shipping || 0));
// //         if (doc.customerId && doc.customerSnapshot) {
// //           const cid = String(doc.customerId);
// //           setCustomerOptions((opts) => [
// //             { value: cid, label: customerLabel(doc.customerSnapshot), customer: doc.customerSnapshot },
// //             ...opts.filter((o) => o.value !== cid && o.value !== 'walkin'),
// //           ]);
// //         }
// //         setCustomer(doc.customerId ? String(doc.customerId) : 'walkin');
// //         setSelectedCustomer(doc.customerSnapshot || null);
// //         setCustomerSearch('');
// //         const spId = String((doc.items || []).find((l) => l.salesPerson)?.salesPerson || '');
// //         if (spId) setSalesPerson(spId);
// //         setItems((doc.items || []).map((l) => ({
// //           ...l,
// //           barcode: l.barcode || l.barcodeNo || '',
// //           name: l.name || l.itemName || '',
// //           rsp: l.rsp ?? l.rate ?? '',
// //         })));
// //       })
// //       .catch(() => {});
// //     return () => { off = true; };
// //     // eslint-disable-next-line react-hooks/exhaustive-deps
// //   }, [editId]);

// //   /* Load an existing PosReturn credit note onto a fresh exchange bill when
// //      opened via /admin/pos/add?exchangeReturn=<posReturnId>. */
// //   const exchangeReturnLoadedRef = useRef('');
// //   useEffect(() => {
// //     if (editId || !exchangeReturnParam || exchangeReturnLoadedRef.current === exchangeReturnParam) return;
// //     exchangeReturnLoadedRef.current = exchangeReturnParam;
// //     let off = false;
// //     fetch(`/api/sell-pos-return/${exchangeReturnParam}`, { cache: 'no-store' })
// //       .then((r) => r.json())
// //       .then((d) => {
// //         if (off || !d?.doc) return;
// //         const ret = d.doc;
// //         if (ret.exchangeInvoiceId) {
// //           setMsg(`Credit note ${ret.invoiceNo || ''} was already used on exchange invoice ${ret.exchangeInvoiceNo || ''}.`);
// //           return;
// //         }
// //         if (ret.businessId) setBusiness(String(ret.businessId));
// //         if (ret.locationId) setLocation(String(ret.locationId));
// //         if (ret.customerId) setCustomer(String(ret.customerId));
// //         setIsExchange(true);
// //         setExchangeReturnId(String(ret._id));
// //         setExchangeReturnNo(ret.invoiceNo || '');
// //         setExchangeInvoiceId(ret.parentInvoiceId ? String(ret.parentInvoiceId) : '');
// //         setExchangeParentNo(ret.parentInvoice || '');
// //         setExchangeReason(ret.reason || 'Exchange');
// //         setItems((ret.items || []).map((l) => ({
// //           itemId: l.originalItemId || l.barcodeNo,
// //           barcodeNo: l.barcodeNo || '',
// //           barcode: l.barcodeNo || '',
// //           code: l.itemCode || l.code || '',
// //           itemCode: l.itemCode || l.code || '',
// //           name: l.itemName || l.description || l.itemCode || '',
// //           itemName: l.itemName || '',
// //           description: l.description || l.itemName || '',
// //           hsn: l.hsn || '',
// //           gst: Number(l.gst || 0),
// //           uom: l.uom || '',
// //           uomType: l.uomType || '',
// //           qty: Number(l.qty || 1),
// //           closing: Number(l.qty || 1),
// //           rsp: Number(l.rsp ?? l.rate ?? 0),
// //           rate: Number(l.rate ?? l.rsp ?? 0),
// //           discountPct: Number(l.discountPct || 0),
// //           salesPerson: l.salesPerson ? String(l.salesPerson) : '',
// //           image: l.image || '',
// //           isReturn: true,
// //           creditLocked: true,
// //         })));
// //         setMsg(`Exchange credit note ${ret.invoiceNo || ''} loaded. Scan new replacement items to complete exchange.`);
// //       })
// //       .catch(() => {});
// //     return () => { off = true; };
// //   }, [editId, exchangeReturnParam]);

// //   function changeBusiness(value) {
// //     setBusiness(value);
// //     setLocation('');
// //     /* the sales person picked belongs to the previous business */
// //     setSalesPerson('');
// //     setCustomer('walkin');
// //     setSelectedCustomer(null);
// //     setCustomerSearch('');
// //     setCustomerOptions([{ value: 'walkin', label: 'Walk-in Customer' }]);
// //     setRedeemPoints(0);
// //     setLoyalty(null);
// //   }

// //   useEffect(() => {
// //     fetch(`/api/pos-counter?perPage=200&business=${business}&location=${location}`).then((r) => r.json()).then((d) => setCounters((d.rows || [])
// //       /* the master offers Active / Inactive; retiring a counter should take
// //          it off the till, not just out of the master list */
// //       .filter((r) => String(r.status || 'Active').toLowerCase() !== 'inactive')
// //       .map((r) => ({ value: String(r._id), label: r.counterName })))).catch(() => {});
// //   }, [business, location]);

// //   useEffect(() => {
// //     if (!permsReady) return;
// //     if (!canReadCustomer) {
// //       setCustomer('walkin');
// //       setSelectedCustomer(null);
// //       setCustomerSearch('');
// //       setCustomerTypes([]);
// //       setShowCustomerForm(false);
// //       setCustomerOptions([{ value: 'walkin', label: 'Walk-in Customer' }]);
// //     }
// //     if (!canReadSalesPerson) {
// //       setSalesPerson('');
// //       setItems((rows) => (rows.some((r) => r.salesPerson) ? rows.map((r) => (r.salesPerson ? { ...r, salesPerson: '' } : r)) : rows));
// //     }
// //   }, [permsReady, canReadCustomer, canReadSalesPerson]);

// //   useEffect(() => {
// //     if (!canReadCustomer) {
// //       setCustomerOptions([{ value: 'walkin', label: 'Walk-in Customer' }]);
// //       return undefined;
// //     }
// //     const selectedOption = customer && customer !== 'walkin' && selectedCustomer
// //       ? { value: customer, label: customerLabel(selectedCustomer), customer: selectedCustomer }
// //       : null;
// //     const baseOptions = selectedOption
// //       ? [selectedOption, { value: 'walkin', label: 'Walk-in Customer' }]
// //       : [{ value: 'walkin', label: 'Walk-in Customer' }];

// //     const query = customerSearch.trim();
// //     if (!query || !business) {
// //       setCustomerOptions(baseOptions);
// //       return undefined;
// //     }

// //     let off = false;
// //     const timer = setTimeout(() => {
// //       fetch(`/api/customer?perPage=30&business=${business}&search=${encodeURIComponent(query)}`)
// //         .then((r) => r.json())
// //         .then((d) => {
// //           if (off) return;
// //           const rows = d.rows || [];
// //           if (rows.length) {
// //             const matched = rows.map((r) => ({ value: String(r._id), label: customerLabel(r), customer: r }));
// //             setCustomerOptions(
// //               matched.some((m) => m.value === 'walkin')
// //                 ? matched
// //                 : [...matched, { value: 'walkin', label: 'Walk-in Customer' }]
// //             );
// //           } else {
// //             setCustomerOptions([
// //               ...(canCreateCustomer ? [{ value: 'add-customer', label: 'Add Customer', addCustomer: true }] : []),
// //               { value: 'walkin', label: 'Walk-in Customer' },
// //             ]);
// //           }
// //         })
// //         .catch(() => {});
// //     }, 250);

// //     return () => { off = true; clearTimeout(timer); };
// //   }, [business, customerSearch, customer, selectedCustomer, canReadCustomer, canCreateCustomer]);

// //   /* Item suggestions for the scan box.

// //      THE CLEANUP HAS TO CANCEL THE ANSWER, NOT JUST THE TIMER. Clearing the
// //      timeout alone left a request that had already gone out still running, and
// //      its `.then` fired after the box had been emptied - so scanning an item
// //      added the line, cleared the box, and then the dropdown reopened over an
// //      empty search with the previous query's results still in it. `off` is
// //      checked before every setState, which is the same guard the business /
// //      location effect above uses. */
// //   useEffect(() => {
// //     const query = code.trim();
// //     if (!query || !business || !location) { setItemSuggestions([]); return undefined; }

// //     let off = false;
// //     const timer = setTimeout(() => {
// //       fetch(`/api/inventory-barcode-list?perPage=10&groupBy=barcode&business=${business}&location=${location}&search=${encodeURIComponent(query)}`)
// //         .then((r) => r.json())
// //         .then((d) => { if (!off) setItemSuggestions(d.rows || []); })
// //         .catch(() => { if (!off) setItemSuggestions([]); });
// //     }, 250);

// //     return () => { off = true; clearTimeout(timer); };
// //   }, [business, location, code]);

// //   function updateItem(index, key, value) {
// //     setItems((rows) => rows.map((row, i) => {
// //       if (i !== index) return row;
// //       if (row.creditLocked && (key === 'qty' || key === 'rsp' || key === 'discountPct')) return row;
// //       /* exchange return (red) line: qty, RSP and Disc % are locked (user, 08-12-2026) */
// //       if (row.isReturn && (key === 'qty' || key === 'rsp' || key === 'discountPct')) return row;
// //       return { ...row, [key]: value };
// //     }));
// //   }

// //   /* STOCK ISSUE and STOCK ADDITION are opposite directions of the same
// //      adjustment, so a line can be one or the other but never both.

// //      Ticking one CLEARS the other rather than refusing the click: an operator
// //      who ticks Addition on a line already marked Issue is correcting the
// //      direction, not making a mistake to be told about, and a checkbox that
// //      silently does nothing is worse than one that moves.

// //      Both unticked stays valid, and is the ordinary case - a line that is
// //      simply being sold adjusts no stock in either direction.

// //      Enforced here rather than at the server, which files ONE ADJUSTMENT PER
// //      FLAG (see registerEntry in app/api/sell-pos/route.js). A line carrying
// //      both produced a Subtraction and an Addition of the same quantity: they
// //      cancel out, so the stock is right, but the Stock Adjustment screen is
// //      left holding two documents that together describe nothing. The server
// //      still reads the two flags independently, so a bill saved before this
// //      change is unaffected.

// //      Only FABRICS and PLAIN FABRICS lines may take a Stock - / + (user,
// //      30-10-2026); the boxes are disabled on every other line. AND the user
// //      must have the adjustStock permission for POS. */
// //   /* STOCK − / + QUANTITY BUTTONS (user, 07-12-2026): each press moves the
// //      line quantity by 0.25. When a CASHIER presses them, Admin / Super Admin
// //      get an alert in the top-bar bell. Presses on one line are batched - one
// //      alert ~2.5s after the last press, carrying the quantity before and after -
// //      so five quick presses make one notification, not five. The server records
// //      only for the Cashier role (read from the session), so this check is just
// //      to save a request. */
// //   const stockPressRef = useRef({});
// //   function reportStockPress(row, qtyBefore, qtyAfter) {
// //     if (!isCashier || !business) return;
// //     const key = String(row.barcodeNo || row.barcode || row.itemId || '');
// //     const pending = stockPressRef.current[key] || { qtyBefore: Number(qtyBefore) || 0, presses: 0 };
// //     clearTimeout(pending.timer);
// //     pending.presses += 1;
// //     pending.qtyAfter = Number(qtyAfter) || 0;
// //     pending.timer = setTimeout(() => {
// //       delete stockPressRef.current[key];
// //       const change = roundStepQty(pending.qtyAfter - pending.qtyBefore, 2);
// //       if (!change) return;
// //       fetch('/api/notifications/pos-stock', {
// //         method: 'POST',
// //         headers: { 'Content-Type': 'application/json' },
// //         body: JSON.stringify({
// //           business, location, finYear,
// //           barcode: row.barcodeNo || row.barcode || '',
// //           itemCode: row.itemCode || '',
// //           description: row.description || row.printDescription || row.name || '',
// //           unit: posQtyConfig(row).unit,
// //           qtyBefore: pending.qtyBefore, qtyAfter: pending.qtyAfter, change, presses: pending.presses,
// //         }),
// //       }).catch(() => { /* an alert that fails to send must never block billing */ });
// //     }, 2500);
// //     stockPressRef.current[key] = pending;
// //   }

// //   /* the exchange return (red) line is locked - no Stock - / + on it (user, 08-12-2026) */
// //   /* (user, 08-12-2026) the Fabrics / Plain Fabrics-only limit is lifted -
// //      every sale line may take a Stock - / +; only the exchange return line
// //      and users without the adjustStock permission are locked out. */
// //   const stockAdjustable = (row) => canAdjustStock && !row?.isReturn;
// //   function setStockFlag(index, key, checked) {
// //     const other = key === 'stockIssue' ? 'stockAddition' : 'stockIssue';
// //     setItems((rows) => rows.map((row, i) => (
// //       i === index && stockAdjustable(row)
// //         ? { ...row, [key]: checked, [other]: checked ? false : row[other] }
// //         : row
// //     )));
// //   }

// //   /* ==================================================== scanning ========

// //      A scan now goes to /api/barcode/scan with intent SELL, so the SERVER
// //      decides whether the unit may be sold: it refuses one that is already
// //      sold, one that is in transit on a transfer, and one held at another
// //      location, and says which. The till previously searched the barcode LIST
// //      and took the first row, which reported none of that - a barcode already
// //      billed at the next counter came back looking perfectly sellable.

// //      Falls back to the item master only when the code is not a barcode at
// //      all, which is how a loose item or a search by name still reaches the
// //      bill.
// //      ==================================================================== */
// //   /* ARROW UP / DOWN REORDER THE BILL.

// //      The highlighted line (activeRow) swaps places with the one above or
// //      below it, and stays highlighted so it can be walked further. Nothing
// //      about the line changes - only its position on the bill.

// //      Keys aimed at a real field are left alone: the Qty / RSP / Disc boxes
// //      and the dropdowns use the arrows themselves. The scan box is the one
// //      exception, because an arrow there does nothing - unless its suggestion
// //      list is open. */
// //   useEffect(() => {
// //     function onKey(e) {
// //       if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
// //       if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
// //       const el = e.target;
// //       const tag = String(el?.tagName || '').toLowerCase();
// //       const inField = tag === 'input' || tag === 'textarea' || tag === 'select' || el?.isContentEditable;
// //       if (inField && el?.dataset?.scanTarget === undefined) return;
// //       if (inField && itemSuggestions.length) return;
// //       if (activeRow === null) return;

// //       const to = activeRow + (e.key === 'ArrowUp' ? -1 : 1);
// //       if (to < 0 || to >= items.length) return;
// //       e.preventDefault();
// //       setItems((rows) => {
// //         const next = [...rows];
// //         [next[activeRow], next[to]] = [next[to], next[activeRow]];
// //         return next;
// //       });
// //       setActiveRow(to);
// //     }
// //     window.addEventListener('keydown', onKey);
// //     return () => window.removeEventListener('keydown', onKey);
// //   }, [activeRow, items.length, itemSuggestions.length]);

// //   /* Esc = BILL IT. With items on the bill and nothing else open, Esc opens
// //      the payment popup (Multiple Pay); Esc again closes it back to the bill.
// //      Any other popup open (calculator, held bills, customer form, shipping,
// //      image preview) keeps Esc for itself. */
// //   /* MANDATORY BEFORE PAY (user, 21-10-2026): a sales person on every line
// //      (the header pick fills new lines; each line can also be set on its own),
// //      the cash counter and the cashier. Checked when Pay is clicked, before
// //      the payment popup opens, and again on submit. '' = all present. */
// //   const noSalesPerson = canReadSalesPerson ? items.filter((item) => !item.salesPerson).length : 0;
// //   /* a quantity on every line - an MTR line can be left at 0 or "0." while typing (22-10-2026) */
// //   const noQty = items.some((item) => !(Number(item.qty) > 0));
// //   const overReturnQtyItem = items.find(
// //     (item) => item.isReturn && Number(item.closing || 0) > 0 && Number(item.qty || 0) > Number(item.closing) + 0.0005
// //   );
// //   const payBlockMsg = noQty ? 'Please enter the quantity on every line.'
// //     : overReturnQtyItem
// //     ? `Return quantity for ${overReturnQtyItem.barcodeNo || overReturnQtyItem.name} cannot exceed ${overReturnQtyItem.closing}.`
// //     : noSalesPerson
// //     ? (noSalesPerson === items.length ? 'Please select the Sales Person.' : 'Please select the Sales Person on every line (' + noSalesPerson + ' line(s) missing).')
// //     : !counter ? 'Please select the Cash Counter.'
// //       : !String(cashier || '').trim() ? 'Cashier is missing - please log in again.' : '';
// //   /* TOP SALES PERSON -> ROWS (user, 21-10-2026): picking it at the top also
// //      sets it on the item rows already on the bill that are empty or still
// //      carry the previous top pick; a row set by hand to someone else keeps
// //      its own. New scans take the top pick as before. */
// //   function pickHeaderSalesPerson(value) {
// //     if (!canReadSalesPerson) return;
// //     const previous = salesPerson;
// //     setSalesPerson(value);
// //     setItems((rows) => rows.map((row) => (!row.salesPerson || row.salesPerson === previous ? { ...row, salesPerson: value || '' } : row)));
// //   }
// //   function openPay() {
// //     if (payBlockMsg) { setMsg(payBlockMsg); beep('err'); return; }
// //     setShowMultiplePay(true);
// //   }

// //   useEffect(() => {
// //     function onEsc(e) {
// //       if (e.key !== 'Escape') return;
// //       if (showMultiplePay) { e.preventDefault(); setShowMultiplePay(false); return; }
// //       if (showCalc || showHolds || showCustomerForm || showShipping || previewImage) return;
// //       if (!items.length) return;
// //       e.preventDefault();
// //       openPay();
// //     }
// //     window.addEventListener('keydown', onEsc);
// //     return () => window.removeEventListener('keydown', onEsc);
// //     // eslint-disable-next-line react-hooks/exhaustive-deps
// //   }, [showMultiplePay, showCalc, showHolds, showCustomerForm, showShipping, previewImage, items.length, payBlockMsg]);

// //   const scannedCodes = useMemo(
// //     () => items.map((row) => row.barcodeNo).filter(Boolean),
// //     [items]
// //   );

// //   /* The same list, but readable BEFORE React has re-rendered.

// //      scannedCodes above is state-derived, and a scan is asynchronous: three
// //      quick triggers of a scanner all start while `items` is still empty, all
// //      send `scanned: []`, and the server's duplicate check has nothing to catch
// //      them with - so one piece of stock lands on the bill three times.

// //      This ref is appended the instant a line is accepted, so the second scan
// //      sees the first. It is re-derived from `items` whenever they change, which
// //      is what lets a removed row be scanned again and what clears it on Clear
// //      Screen and after a sale. */
// //   const scannedRef = useRef([]);
// //   useEffect(() => { scannedRef.current = scannedCodes; }, [scannedCodes]);

// //   const addScanned = useCallback(async (raw) => {
// //     /* ALWAYS SEARCHED IN CAPITALS (user, 26-10-2026). The app shows every
// //        text box in capitals (globals.css) but a small-letter value stayed
// //        small, and the barcode match is exact - so a typed "7a3075" looked
// //        like 7A3075 yet came back "No item or barcode found". Barcodes are
// //        stored in capitals; item / name searches ignore case anyway. */
// //     const query = String(raw || '').trim().toUpperCase();
// //     if (!query) return;

// //     /* An exchange line has to be traceable to the sale it is coming back
// //        from, so the invoice number is collected before anything is scanned. */


// //     if (!business || !location) {
// //       setMsg('Choose the business and location before scanning.');
// //       beep('err');
// //       return;
// //     }

// //     /* The FIRST line of an exchange is the piece coming back, so it is looked
// //        up as a return (sold, on this invoice). Everything after it is the
// //        replacement and goes through the normal SELL rules. */
// //     const isReturnLeg = isExchange && !items.some((r) => r.isReturn);

// //     /* Exchange: the piece decides the invoice, not the other way round. Its
// //        past sales are listed and the operator picks one; the actual return scan
// //        runs from that choice in takeExchangePick(). */
// //     if (isReturnLeg) {
// //       setExchangeBusy(true);
// //       try {
// //         const qs = new URLSearchParams({ code: query, business, location: location || '' });
// //         const r = await fetch('/api/sell-pos/recent?' + qs, { cache: 'no-store' });
// //         const d = await r.json();
// //         const rows = d.rows || [];
// //         if (!rows.length) {
// //           setMsg(`No past sale found for "${query}".`);
// //           beep('err');
// //           return;
// //         }
// //         setExchangePick({ code: query, rows });
// //         setCode('');
// //       } catch {
// //         setMsg('Could not look up past sales for that item.');
// //         beep('err');
// //       } finally {
// //         setExchangeBusy(false);
// //       }
// //       return;
// //     }

// //     const res = await lookupBarcode(query, scannedRef.current);

// //     if (res.ok) {
// //       addBarcodeUnit(res.unit);
// //       return;
// //     }

// //     /* A code the barcode engine does not recognise may still be an item
// //        code or a product name - fall through to the item master. Anything
// //        else is a real refusal and must be shown, not swallowed. */
// //     if (res.code !== 'BARCODE_NOT_FOUND') {
// //       setMsg(res.error);
      
// //       beep('err');
// //       return;
// //     }

// //     try {
// //       const response = await fetch(`/api/item?perPage=10&business=${business}&search=${encodeURIComponent(query)}`);
// //       const data = await response.json();
// //       const hit = (data.rows || [])[0];
// //       if (!hit) { setMsg(`No item or barcode found for "${query}"`); beep('err'); return; }

// //       const detail = await fetch(`/api/item/${hit._id}/detail`).then((r) => r.json()).catch(() => ({}));
// //       const item = detail.item || {};
// //       const product = {
// //         itemId: hit._id, barcodeNo: '', barcode: '',
// //         code: item.itemCode || hit.itemCode || hit.name,
// //         itemCode: item.itemCode || hit.itemCode || '',
// //         name: item.name || hit.name,
// //         description: item.description || hit.description || item.name || hit.name,
// //         hsn: item.hsnCode || '', gst: Number(item.slabs?.[0]?.igst || 0), qty: 1,
// //         rsp: Math.trunc(Number(item.rsp ?? hit.rsp ?? 0)), discountPct: 0, image: hit.image || '',
// //         uom: item.uom || '', salesPerson: canReadSalesPerson ? (salesPerson || '') : '',
// //       };
// //       setItems((rows) => [{ ...product, isReturn: isExchange && !rows.some((r) => r.isReturn) }, ...rows]);
// //       setActiveRow(0);
// //       setSelectedProduct(product);
// //       setCode(''); setMsg('');
// //       beep('ok');
// //     } catch {
// //       setMsg('Item lookup failed');
// //       beep('err');
// //     }
// //   }, [business, location, lookupBarcode, scannedCodes, salesPerson, beep, isExchange, items]);

// //   /* The physical scanner: listens on the window, so it works with focus
// //      anywhere on the till - which is the requirement that the operator should
// //      not have to click into the search box first. */
// //   useScanner(addScanned, { enabled: Boolean(business && location) });

// //   /* Kept as the name the search box and the suggestion list already call. */
// //   function scan() { return addScanned(code); }

// //   /* The operator has chosen which sale the piece is coming back from. The scan
// //      runs now, against THAT invoice, so the engine still refuses a piece that
// //      was not sold on it. The line inherits the sales person off the chosen sale
// //      - a return belongs to whoever made it, not to whoever is at the till. */
// //   async function takeExchangePick(row) {
// //     setExchangeBusy(true);
// //     try {
// //       setExchangeInvoiceId(row._id);
// //       setExchangeParentNo(row.invoiceNo || '');
// //       const res = await lookupReturn(row.barcodeNo || exchangePick?.code || '', []);
// //       if (!res.ok) { setMsg(res.error); beep('err'); return; }
// //       addBarcodeUnit(res.unit, {
// //         ...(row.salesPerson ? { salesPerson: row.salesPerson } : {}),
// //         ...(Number(row.qty) > 0 && Number(row.qty) < 1 ? { qty: Number(row.qty) } : {}),
// //       });
// //       setExchangePick(null);
// //       beep('ok');
// //     } finally {
// //       setExchangeBusy(false);
// //     }
// //   }

// //   /* Adds a unit the server has just validated. Newest first, so the piece just
// //      scanned is the top row and the operator does not have to look down a long
// //      bill to confirm it landed.

// //      Exchange is unaffected: isReturn is decided from what is already on the
// //      bill, not from position, so the first piece scanned is still the return
// //      however the rows are ordered - it just sits at the BOTTOM once other
// //      lines are added on top of it. */
// //   /* `overrides` lets the exchange leg carry values belonging to the ORIGINAL
// //      sale rather than to current till state - the sales person being the one
// //      that matters. */
// //   function addBarcodeUnit(unit, overrides = {}) {
// //     /* Last gate before the row is pushed. The server refuses a repeat scan
// //        too, but two scans that overlap can both pass it - see scannedRef.

// //        The exchange RETURN leg is exempt, worked out exactly as setItems below
// //        works out `isReturn`: the first line of an exchange is the piece coming
// //        back, and it must be allowed on even if that barcode is somehow already
// //        listed. Everything after it is an ordinary sale and is checked. */
// //     const isReturnLeg = isExchange && !items.some((r) => r.isReturn);
// //     const already = unit.barcodeNo
// //       && !isReturnLeg
// //       && scannedRef.current.some((b) => String(b) === String(unit.barcodeNo));
// //     if (already) {
// //       setMsg('Barcode ' + unit.barcodeNo + ' is already on this bill.');
// //       beep('err');
// //       setCode('');
// //       setItemSuggestions([]);
// //       return;
// //     }
// //     if (unit.barcodeNo) scannedRef.current = [...scannedRef.current, unit.barcodeNo];

// //     const product = {
// //       itemId: unit._id,
// //       barcodeNo: unit.barcodeNo,
// //       barcode: unit.barcodeNo,
// //       code: unit.itemCode || unit.itemName,
// //       itemCode: unit.itemCode || '',
// //       name: unit.itemName || unit.description || unit.itemCode,
// //       itemName: unit.itemName || unit.description || unit.itemCode,
// //       description: unit.description || unit.itemName || '',
// //       hsn: unit.hsn || '',
// //       gst: Number(unit.gst || 0),
// //       uom: unit.uom || '',
// //       uomType: unit.uomType || '',
// //       /* the label's group - decides whether the Stock - / + boxes are offered (30-10-2026) */
// //       groupName: unit.groupName || '',
// //       batchType: unit.batchType || '',
// //       /* Always starts at 1 - the customer is usually buying one of what was
// //          scanned, and a batch barcode holding 16 metres should not bill all 16
// //          because it was passed over the scanner.

// //          The unit's full quantity is still carried, as `closing` below: it is
// //          the ceiling the stepper enforces, so 1 to 16 is reachable but 17 is
// //          not. */
// //       qty: 1,
// //       /* This barcode's own stock quantity, straight off the barcodeLabel row
// //          the server just validated - what prints as "Closing: n" and caps the
// //          QTY stepper. Kept separate from `qty` above, which is the quantity
// //          being SOLD and is edited by the operator. */
// //       closing: Number(unit.availableQty || unit.qty) || 0,
// //       /* whole rupees - the paise are dropped, as everywhere on the till */
// //       rsp: Math.trunc(Number(unit.offerPrice || unit.rsp || 0)),
// //       discountPct: 0,
// //       image: unit.image || '',
// //       grcNo: unit.grcNo || '',
// //       salesPerson: canReadSalesPerson ? (salesPerson || '') : '',
// //       ...(canReadSalesPerson ? overrides : { ...overrides, salesPerson: '' }),
// //     };
// //     setItems((rows) => [{ ...product, isReturn: isExchange && !rows.some((r) => r.isReturn) }, ...rows]);
// //     setActiveRow(0);
// //     setSelectedProduct(product);
// //     setItemSuggestions([]);
// //     setCode('');
// //     setMsg('');

// //     /* Where the cursor goes next depends on what was scanned.

// //        BATCH  - one barcode stands for a whole lot, so the quantity is still
// //                 unknown: the cursor lands in that row's Qty box, which clears
// //                 itself ready to type.
// //        UNIQUE - one barcode is one piece, quantity already known: the cursor
// //                 goes straight back to the scan box for the next item.

// //        Requested through state rather than moved here directly. The row does
// //        not exist in the DOM until React has committed this update, and a
// //        requestAnimationFrame can fire before that commit - which is why the
// //        first attempt silently did nothing. The effect below runs after the
// //        commit, when the input is really there. */
// //     /* The jump into a BATCH row's Qty box is switched off (user,
// //        13-10-2026): every scan, batch or unique, hands the cursor back to the
// //        scan box. The cashier clicks the Qty box when a batch quantity needs
// //        changing. The 'qty' target is left in the effect above, unused. */
// //     setFocusAfterAdd('scan');
// //     beep('ok');
// //   }

// //   /* The suggestion list hands over a row from the barcode list, which is a
// //      display shape rather than a validated unit - so it goes back through the
// //      same scan path instead of being trusted. */
// //   function addBarcodeItem(barcodeHit) {
// //     return addScanned(barcodeHit.barcodeNo || barcodeHit.itemCode);
// //   }

// //   const loadHolds = useCallback(async () => {
// //     if (!business || !location) { setHolds([]); return; }
// //     try {
// //       const qs = new URLSearchParams({ business, location, finYear });
// //       const r = await fetch('/api/pos-hold?' + qs, { cache: 'no-store' });
// //       const d = await r.json();
// //       setHolds(d.rows || []);
// //     } catch { /* the badge is not worth an error banner */ }
// //   }, [business, location, finYear]);

// //   useEffect(() => { loadHolds(); }, [loadHolds]);

// //   /* "Last Bill" label beside Main Reports (user, 21-10-2026) - the newest
// //      bill number for this business / location / year. Saving a bill leaves
// //      for the receipt, so loading on scope change is enough. */
// //   const [lastBillNo, setLastBillNo] = useState('');
// //   useEffect(() => {
// //     if (!business) { setLastBillNo(''); return undefined; }
// //     let live = true;
// //     const qs = new URLSearchParams({ business, location: location || '', finYear });
// //     fetch('/api/sell-pos/last?' + qs, { cache: 'no-store' })
// //       .then((r) => r.json())
// //       .then((d) => { if (live) setLastBillNo(d.invoiceNo || ''); })
// //       .catch(() => { if (live) setLastBillNo(''); });
// //     return () => { live = false; };
// //   }, [business, location, finYear]);

// //   /* Park the current bill and clear the screen for the next customer. */
// //   async function holdBill() {
// //     if (!items.length) { setMsg('Add an item before holding the bill.'); beep('err'); return; }
// //     setHolding(true);
// //     try {
// //       const record = selectedCustomer || customerOptions.find((o) => o.value === customer)?.customer;
// //       const r = await fetch('/api/pos-hold', {
// //         method: 'POST',
// //         headers: { 'Content-Type': 'application/json' },
// //         body: JSON.stringify({
// //           business, location, finYear,
// //           data: {
// //             date: saleDate,
// //             customerId: canReadCustomer && customer !== 'walkin' ? customer : null,
// //             customerName: canReadCustomer ? (customerOptions.find((o) => o.value === customer)?.label || '') : '',
// //             customerContact: canReadCustomer ? (record?.billingMobile || '') : '',
// //             customerSnapshot: canReadCustomer && customer !== 'walkin' ? (record || null) : null,
// //             counterId: counter || null,
// //             billingType: payMode,
// //             exempted: 'NO',
// //             salesPerson: canReadSalesPerson ? salesPerson : '',
// //             items: canReadSalesPerson ? items : items.map(({ salesPerson: _sp, ...rest }) => rest),
// //             shipping: Number(shipping || 0),
// //             totalAmount: netAmount,
// //             totalQty: qty,
// //           },
// //         }),
// //       });
// //       const d = await r.json();
// //       if (!r.ok) { setMsg(d.error || 'Could not hold this bill'); beep('err'); return; }

// //       clearTill();
// //       await loadHolds();
// //       setMsg('Bill held at ' + d.holdNo + '. Resume it from Held.');
// //       beep('ok');
// //     } catch {
// //       setMsg('Could not hold this bill');
// //       beep('err');
// //     } finally {
// //       setHolding(false);
// //     }
// //   }

// //   /* Everything the Hold and Clear Screen paths both have to reset. Kept in one
// //      place so a new till field cannot be added to one and forgotten in the
// //      other - which is how a "cleared" screen keeps the last customer. */
// //   function clearTill() {
// //     setItems([]);
// //     scannedRef.current = [];
// //     setActiveRow(null);
// //     /* the next bill is a different bill, and may be a different customer */
// //     setRedeemPoints(0);
// //     setLoyalty(null);
// //     setSelectedProduct(null);
// //     setCustomer('walkin');
// //     setSelectedCustomer(null);
// //     setCounter('');
// //     setPayMode('Cash');
// //     setSalesPerson('');
// //     setShipping(0);
// //     setShippingDraft('');
// //     setLineDiscPct('');
// //     setLineDiscAmt('');
// //     setIsExchange(false);
// //     setExchangePick(null);
// //     setExchangeInvoiceId('');
// //     setExchangeParentNo('');
// //     setExchangeReturnId('');
// //     setExchangeReturnNo('');
// //     setExchangeReason('Exchange');
// //   }

// //   /* BILL IN PROGRESS SURVIVES A PAGE REFRESH (user, 22-10-2026). The lines
// //      and the picks around them are kept in this browser's localStorage, one
// //      copy per business / location / year, and put back when the till opens
// //      on that scope with an empty bill. The copy is dropped when the bill is
// //      emptied (Clear Screen, Hold, last line removed) and when it is saved,
// //      so a billed sale can never come back. Stock is re-checked by the server
// //      on save as always. */
// //   const draftKey = business && location ? `posTillDraft:${business}:${location}:${finYear}` : '';
// //   const draftLoadedRef = useRef('');      // the scope whose copy has been read
// //   const draftJustLoadedRef = useRef(false);
// //   useEffect(() => {
// //     if (editId || exchangeReturnParam) return;
// //     if (!draftKey || draftLoadedRef.current === draftKey) return;
// //     draftLoadedRef.current = draftKey;
// //     draftJustLoadedRef.current = true;
// //     if (items.length) return;
// //     try {
// //       const saved = JSON.parse(window.localStorage.getItem(draftKey) || 'null');
// //       if (!saved || !Array.isArray(saved.items) || !saved.items.length) return;
// //       setItems(canReadSalesPerson ? saved.items : saved.items.map(({ salesPerson: _sp, ...rest }) => rest));
// //       setActiveRow(null);
// //       setSalesPerson(canReadSalesPerson ? (saved.salesPerson || '') : '');
// //       setCounter(saved.counter || '');
// //       setPayMode(saved.payMode || 'Cash');
// //       setShipping(Number(saved.shipping || 0));
// //       setLineDiscPct(saved.lineDiscPct || '');
// //       setLineDiscAmt(saved.lineDiscAmt || '');
// //       setSelectedProduct(saved.selectedProduct || null);
// //       if (canReadCustomer && saved.customer && saved.customer !== 'walkin' && saved.customerOption) {
// //         setCustomerOptions((rows) => [saved.customerOption, ...rows.filter((r) => r.value !== saved.customerOption.value && r.value !== 'walkin')]);
// //         setCustomer(saved.customer);
// //         setSelectedCustomer(saved.selectedCustomer || null);
// //       }
// //     } catch { /* storage blocked or a bad copy - start empty */ }
// //     // eslint-disable-next-line react-hooks/exhaustive-deps
// //   }, [draftKey]);
// //   useEffect(() => {
// //     if (editId || exchangeReturnParam || isExchange || items.some((r) => r.isReturn)) return;
// //     if (!draftKey || draftLoadedRef.current !== draftKey) return;
// //     /* the render that read the copy still has the empty bill - skip it so
// //        the copy is not wiped before it lands */
// //     if (draftJustLoadedRef.current) { draftJustLoadedRef.current = false; return; }
// //     if (submittingRef.current) return;
// //     try {
// //       if (!items.length) { window.localStorage.removeItem(draftKey); return; }
// //       const customerOption = customer !== 'walkin' ? customerOptions.find((o) => o.value === customer) || null : null;
// //       window.localStorage.setItem(draftKey, JSON.stringify({
// //         items, salesPerson, counter, payMode, shipping, lineDiscPct, lineDiscAmt, selectedProduct,
// //         customer, selectedCustomer, customerOption: customerOption && { value: customerOption.value, label: customerOption.label, customer: customerOption.customer },
// //       }));
// //     } catch { /* storage full or blocked - the bill still works, it just won't survive a refresh */ }
// //   }, [draftKey, items, salesPerson, counter, payMode, shipping, lineDiscPct, lineDiscAmt, selectedProduct, customer, selectedCustomer, customerOptions]);

// //   /* Pull a parked bill back onto the screen. The hold is deleted as it is
// //      resumed, so the same one cannot be opened at two counters and billed
// //      twice. */
// //   async function resumeHold(id) {
// //     try {
// //       const r = await fetch('/api/pos-hold/' + id, { cache: 'no-store' });
// //       const d = await r.json();
// //       if (!r.ok || !d.doc) { setMsg('That held bill is no longer available'); beep('err'); return; }

// //       const h = d.doc;
// //       const resumedItems = Array.isArray(h.items) ? h.items : [];
// //       setItems(canReadSalesPerson ? resumedItems : resumedItems.map(({ salesPerson: _sp, ...rest }) => rest));
// //       setActiveRow(null);
// //       setRedeemPoints(0);
// //       setLoyalty(null);
// //       if (canReadCustomer && h.customerId) {
// //         const resumedId = String(h.customerId);
// //         const resumedSnap = h.customerSnapshot || null;
// //         const resumedLabel = h.customerName
// //           || (resumedSnap ? customerLabel(resumedSnap) : '')
// //           || resumedId;
// //         setCustomerOptions((rows) => [
// //           { value: resumedId, label: resumedLabel, customer: resumedSnap },
// //           ...rows.filter((row) => row.value !== resumedId && row.value !== 'walkin'),
// //         ]);
// //         setCustomer(resumedId);
// //         setSelectedCustomer(resumedSnap);
// //       } else {
// //         setCustomer('walkin');
// //         setSelectedCustomer(null);
// //       }
// //       setCounter(h.counterId ? String(h.counterId) : '');
// //       setPayMode(h.billingType || 'Cash');
// //       setSalesPerson(canReadSalesPerson ? (h.salesPerson || '') : '');
// //       setShipping(Number(h.shipping || 0));
// //       if (h.date) setSaleDate(String(h.date).slice(0, 10));

// //       await fetch('/api/pos-hold/' + id, { method: 'DELETE' });
// //       setShowHolds(false);
// //       await loadHolds();
// //       setMsg('');
// //       beep('ok');
// //     } catch {
// //       setMsg('Could not resume that bill');
// //       beep('err');
// //     }
// //   }

// //   async function discardHold(id) {
// //     if (!window.confirm('Discard this held bill?')) return;
// //     await fetch('/api/pos-hold/' + id, { method: 'DELETE' }).catch(() => {});
// //     await loadHolds();
// //   }

// //   function useExistingCustomer(existing) {
// //     if (!existing?._id) return;
// //     const id = String(existing._id);
// //     const option = { value: id, label: customerLabel(existing), customer: existing };
// //     setRedeemPoints(0);
// //     setLoyalty(null);
// //     setCustomerOptions([option, { value: 'walkin', label: 'Walk-in Customer' }]);
// //     setCustomer(id);
// //     setSelectedCustomer(existing);
// //     setCustomerSearch('');
// //     setCustomerFormError('');
// //     setExistingCustomerMatch(null);
// //     setShowCustomerForm(false);
// //     setMsg('');
// //   }

// //   async function saveCustomer(event) {
// //     event.preventDefault();
// //     setCustomerFormError('');
// //     setExistingCustomerMatch(null);
// //     if (!customerForm.typeId) {
// //       setCustomerFormError('Create a customer type in Customer Type master first.');
// //       return;
// //     }
// //     setSavingCustomer(true);

// //     const payload = customerForm.businessType === 'Registered'
// //       ? {
// //         ...customerForm,
// //         firstName: String(customerForm.firstName || '').trim()
// //           || String(customerForm.businessName || '').trim(),
// //         prefix: '',
// //         gender: '',
// //       }
// //       : { ...customerForm, gstNo: '', businessName: '' };
// //     /* A cashier's type is not theirs to choose - pin it to POS CUSTOMER even
// //        if the form state somehow carries another id. The server enforces the
// //        same rule, so this is belt-and-braces, not the only check. */
// //     /* the popup's Type box is editable for every role now - only an empty
// //        selection falls back to POS CUSTOMER for cashiers */

// //     try {
// //       const response = await fetch('/api/customer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ business, quick: true, data: payload }) });
// //       const data = await response.json();
// //       if (response.status === 409 && data.existingCustomer) {
// //         setExistingCustomerMatch(data.existingCustomer);
// //         setCustomerFormError(data.error || 'A customer with this mobile number already exists.');
// //         return;
// //       }
// //       if (!response.ok) throw new Error(data.errors ? Object.values(data.errors).join(', ') : data.error || 'Unable to save customer');
// //       const savedCustomer = { ...customerForm, contactId: data.customer?.contactId || '', _id: data.id, typeId: data.customer?.typeId || customerForm.typeId };
// //       const option = { value: data.id, label: customerLabel(savedCustomer), customer: savedCustomer };
// //       setRedeemPoints(0);
// //       setLoyalty(null);
// //       setCustomerOptions([option, { value: 'walkin', label: 'Walk-in Customer' }]);
// //       setCustomer(data.id);
// //       setSelectedCustomer(savedCustomer);
// //       setCustomerSearch('');
// //       setShowCustomerForm(false);
// //       setCustomerForm({ ...CUSTOMER_DEFAULTS, typeId: customerForm.typeId });
// //       setMsg('');
// //     } catch (error) { setCustomerFormError(error.message); } finally { setSavingCustomer(false); }
// //   }

// //   function closeCustomerForm() {
// //     setShowCustomerForm(false);
// //     setCustomerFormError('');
// //     setExistingCustomerMatch(null);
// //     setCustomerSearch('');
// //     setCustomer('walkin');
// //     setSelectedCustomer(null);
// //     setRedeemPoints(0);
// //     setLoyalty(null);
// //   }

// //   /* Opens a blank Add Customer form. Reached two ways: the "add" row the
// //      dropdown offers when a searched phone number matches nobody, and the +
// //      button next to the picker - the deployed till has both. Any digits already
// //      typed into the search box are carried into Mobile so they are not retyped. */
// //   function openCustomerForm() {
// //     if (!canCreateCustomer) return;
// //     setCustomerFormError('');
// //     setExistingCustomerMatch(null);
// //     setCustomer('walkin');
// //     setSelectedCustomer(null);
// //     setRedeemPoints(0);
// //     setLoyalty(null);
// //     setCustomerForm((current) => ({
// //       ...CUSTOMER_DEFAULTS,
// //       /* POS CUSTOMER is the default for every role; the operator may pick
// //          any other Customer contact type before saving */
// //       typeId: posTypeId || retailFirst(customerTypes) || current.typeId || '',
// //       billingMobile: customerSearch.trim(),
// //     }));
// //     setShowCustomerForm(true);
// //   }

// //   /* The type options load asynchronously. If the modal is already open when
// //      they arrive (or the role answer lands after it opened), a cashier's Type
// //      box is re-pinned to POS CUSTOMER rather than left on whatever it had. */
// //   useEffect(() => {
// //     /* fill an EMPTY type with POS CUSTOMER once the options arrive - never
// //        overwrite a type the operator already picked */
// //     if (!showCustomerForm || !posTypeId) return;
// //     setCustomerForm((current) => (
// //       current.typeId ? current : { ...current, typeId: posTypeId }
// //     ));
// //   }, [isCashier, showCustomerForm, posTypeId]);

// //   function selectCustomer(value) {
// //     const option = customerOptions.find((row) => row.value === value);
// //     if (option?.addCustomer) { openCustomerForm(); return; }
// //     setRedeemPoints(0);
// //     setLoyalty(null);
// //     if (!value || value === 'walkin') {
// //       setCustomer('walkin');
// //       setSelectedCustomer(null);
// //       setCustomerSearch('');
// //       return;
// //     }
// //     setCustomer(value);
// //     setSelectedCustomer(option?.customer || null);
// //     setCustomerSearch('');
// //   }

// //   /* A line added in exchange mode is stock coming back, so its money and its
// //      quantity both carry a minus. The row keeps a POSITIVE qty on screen - the
// //      cashier counts pieces, not signed pieces - and the sign is applied here,
// //      once, where every total is derived. */
// //   const rows = items.map((row) => {
// //     const sign = row.isReturn ? -1 : 1;
// //     const gross = Number(row.rsp || 0) * Number(row.qty || 0);
// //     return {
// //       ...row,
// //       discountAmount: round2(sign * gross * Number(row.discountPct || 0) / 100),
// //       lineTotal: round2(sign * gross * (1 - Number(row.discountPct || 0) / 100)),
// //     };
// //   });
// //   const qty = roundStepQty(rows.reduce((sum, row) => sum + (row.isReturn ? -1 : 1) * Number(row.qty || 0), 0), 2);
// //   /* The same total split into pieces and metres - 1 saree and 10.5 metres
// //      is not 11.5 of anything. A barcoded line carries its own uomType; any
// //      other line is read from its UOM text by uomTypeOf(), the app's one rule
// //      for "is this metres" (the POS list's Qty Sold card uses the same). */
// //   const qtyOf = (kind) => Math.round(rows.reduce((sum, row) => {
// //     const stored = String(row.uomType || '').trim().toUpperCase();
// //     const type = stored === 'PC' || stored === 'MTR' ? stored : uomTypeOf(row.uom);
// //     return type === kind ? sum + (row.isReturn ? -1 : 1) * Number(row.qty || 0) : sum;
// //   }, 0) * 100) / 100;
// //   const qtyPc = qtyOf('PC');
// //   const qtyMtr = qtyOf('MTR');
  
// //   // sagar


// //   // const billValue = rows.reduce((sum, row) => sum + row.lineTotal, 0);
// //   // const tax = exempted ? 0 : rows.reduce((sum, row) => sum + row.lineTotal * Number(row.gst || 0) / 100, 0);
// //   // /* Net amount = goods + tax + shipping. Every place that used to add
// //   //    `billValue + tax` now reads this, so the footer, the Total Payable bar,
// //   //    the payment dialog and the figure POSTed to the server cannot drift
// //   //    apart once a shipping charge is on the bill. */
// //   // const netAmount = billValue + tax + Number(shipping || 0);


















// // ///////new code without tax add on top of bill value
// //   const billValue = round2(rows.reduce((sum, row) => sum + row.lineTotal, 0));
// //   /* RSP is GST-inclusive, as on the deployed till: the customer pays the
// //      ticket price and the tax is backed OUT of it for the record, never added
// //      on top. 295 at 5% bills 295, of which 14.05 is tax and 280.95 taxable. */
// //   const tax = round2(rows.reduce((sum, row) => {
// //     const rate = Number(row.gst || 0);
// //     return sum + (row.lineTotal - row.lineTotal / (1 + rate / 100));
// //   }, 0));
// //   const taxableAmount = round2(billValue - tax);
// //   /* Final Net Amount rounds once to the nearest whole rupee (>= 0.50 up, < 0.50 down)
// //      without altering GST, taxable amount, discounts, or line totals. */
// //   const rawNetAmount = round2(billValue + Number(shipping || 0));
// //   const netAmount = roundRupee(rawNetAmount);




// //   /* ------------------------------------------------------------------
// //      LOYALTY POINTS.

// //      Three things, all of which stay at nothing unless the business has an
// //      active Loyalty Point master AND a named customer is on the bill: what
// //      they hold, how much of it this bill may take, and how many the cashier
// //      has chosen to spend.

// //      The server decides all of it again on save. This is the screen agreeing
// //      with the customer, not the authority on their balance - another counter
// //      may have spent the same points while this bill was being rung up, and
// //      that is refused there. See app/api/sell-pos/route.js.
// //      ------------------------------------------------------------------ */
// //   const [loyalty, setLoyalty] = useState(null);
// //   const [redeemPoints, setRedeemPoints] = useState(0);

// //   /* Clear any applied redemption immediately on business/customer switch so
// //      stale values from the previous customer can never leak while re-checking. */
// //   useEffect(() => {
// //     setRedeemPoints(0);
// //     setLoyalty(null);
// //   }, [business, customer]);

// //   useEffect(() => {
// //     if (!business || !canReadCustomer) { setLoyalty(null); return undefined; }

// //     let off = false;
// //     const qs = new URLSearchParams({
// //       business,
// //       customer: customer === 'walkin' ? '' : customer,
// //       amount: String(netAmount || 0),
// //     });
// //     if (saleDate) qs.set('date', saleDate);

// //     fetch('/api/loyalty?' + qs, { cache: 'no-store' })
// //       .then((r) => r.json())
// //       .then((d) => {
// //         if (off) return;
// //         setLoyalty(d && d.active ? d : null);
// //       })
// //       .catch(() => { if (!off) setLoyalty(null); });

// //     return () => { off = true; };
// //   }, [business, customer, netAmount, saleDate, canReadCustomer]);

// //   /* Eligible only when BOTH global loyalty is active AND the customer's
// //      Contact Type has loyaltyPointsApplicable enabled. */
// //   const loyaltyEligible = Boolean(
// //     canReadCustomer && loyalty && loyalty.active && loyalty.eligible === true && customer !== 'walkin'
// //   );

// //   /* A choice cannot outlive what allows it. Switching customer, emptying the
// //      bill or discounting it below the redemption minimum all change what may
// //      be spent, and a figure left over from the previous state would be refused
// //      on save with a message the cashier has no way to connect to what they
// //      did. Trimmed rather than cleared, so a smaller allowance keeps as much of
// //      the intent as it can. */
// //   const maxRedeem = loyaltyEligible ? Number(loyalty.allowedPoints || 0) : 0;
// //   useEffect(() => {
// //     if (!loyaltyEligible) {
// //       setRedeemPoints(0);
// //       return;
// //     }
// //     setRedeemPoints((current) => (current > maxRedeem ? maxRedeem : current));
// //   }, [loyaltyEligible, maxRedeem]);

// //   const redeemAmount = loyaltyEligible ? round2(redeemPoints * Number(loyalty.pointsToInr || 0)) : 0;
// //   /* what the customer actually hands over */
// //   const payableAfterPoints = round2(Math.max(0, netAmount - redeemAmount));

// //   /* WHAT THIS BILL WILL EARN - shown before it is rung up, so the cashier can
// //      answer "how many will I get" without guessing.

// //      Uses the unrounded Taxable Amount (less any redeemed loyalty amount so
// //      spending points does not earn more of them) and rounds ONLY the final
// //      loyalty points result to the nearest whole number (>= 0.50 up, < 0.50 down). */
// //   const earnPreview = (() => {
// //     const earnBase = Math.max(0, Number(taxableAmount || 0) - redeemAmount);
// //     if (!loyaltyEligible || earnBase <= 0) return 0;
// //     /* the six-field master: one point per every purchaseAmountForOnePoint
// //        rupees. The percentage arithmetic below only serves a config saved
// //        before that master and never re-saved. */
// //     if (loyalty.perAmountModel) {
// //       const per = Number(loyalty.purchaseAmountForOnePoint || 0);
// //       return per > 0 ? Math.round(earnBase / per + Number.EPSILON) : 0;
// //     }
// //     const pct = Number(loyalty.earningPercentage || 0);
// //     if (pct <= 0) return 0;
// //     const min = Number(loyalty.minPurchaseAmount || 0);
// //     if (min > 0 && earnBase < min) return 0;
// //     const cap = Number(loyalty.maxRewardPoint || 0);
// //     const points = Math.round((earnBase * pct) / 100 + Number.EPSILON);
// //     return Math.max(0, cap > 0 ? Math.min(points, cap) : points);
// //   })();

// //   const balanceAfterBill = loyaltyEligible
// //     ? Math.max(0, Number(loyalty.balance || 0) - redeemPoints + earnPreview)
// //     : 0;

// //   const timeStr = (() => {
// //     if (!now) return '';
// //     const hours24 = now.getHours();
// //     const minutes = String(now.getMinutes()).padStart(2, '0');
// //     const suffix = hours24 < 12 ? 'AM' : 'PM';
// //     const hours12 = hours24 % 12 || 12;
// //     return `${hours12}:${minutes} ${suffix}`;
// //   })();

// //   async function submitPayment(paymentData) {
// //     /* ONE SAVE PER BILL (user, 22-10-2026): a second Submit click while the
// //        first is still saving made a second invoice. The ref locks at once
// //        (state alone updates too late for a quick double click); it is let go
// //        only on an error - on success the till leaves for the receipt. */
// //     if (submittingRef.current) return;
// //     const hasReturnLines = items.some((row) => row.isReturn);
// //     if (!items.length || (!hasReturnLines && !exchangeReturnId && netAmount <= 0)) {
// //       setMsg('Add an item before submitting payment.');
// //       return;
// //     }
// //     /* the same mandatory check as openPay(), again on submit (user,
// //        21-10-2026). The popup closes so the message is seen. */
// //     if (payBlockMsg) { setShowMultiplePay(false); setMsg(payBlockMsg); beep('err'); return; }
// //     submittingRef.current = true;
// //     setSubmitting(true);
// //     try {
// //       const paid = paymentData.payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
// //       const customerRecord = canReadCustomer
// //         ? (selectedCustomer || customerOptions.find((option) => option.value === customer)?.customer)
// //         : null;
// //       const submitItems = canReadSalesPerson
// //         ? items
// //         : items.map(({ salesPerson: _sp, ...rest }) => rest);
// //       const response = await fetch(editId ? `/api/sell-pos/${editId}` : '/api/sell-pos', {
// //         method: editId ? 'PUT' : 'POST',
// //         headers: { 'Content-Type': 'application/json' },
// //         body: JSON.stringify({
// //           business, location, finYear,
// //           data: {
// //             date: saleDate, finYear,
// //             customerId: canReadCustomer && customer !== 'walkin' ? customer : null,
// //             customerContact: canReadCustomer ? (customerRecord?.billingMobile || '') : '',
// //             customerSnapshot: canReadCustomer && customer !== 'walkin' ? (customerRecord || null) : null,
// //             counterId: counter || null,
// //             billingType: payMode,
// //             exempted: 'NO',
// //             items: submitItems,
// //             payments: paymentData.payments,
// //             sellNote: paymentData.sellNote,
// //             staffNote: paymentData.staffNote,
// //             salesChannel: paymentData.salesChannel || '',
// //             shipping: Number(shipping || 0),
// //             totalAmount: netAmount,
// //             paid,
// //             exchangeInvoiceId: !editId && exchangeInvoiceId ? exchangeInvoiceId : undefined,
// //             exchangeReturnId: !editId && exchangeReturnId ? exchangeReturnId : undefined,
// //             exchangeReason: !editId && (isExchange || hasReturnLines) ? exchangeReason : undefined,
// //             /* the server re-reads the balance and the master and decides for itself; this is the request, not the ruling */
// //             loyaltyRedeemPoints: loyaltyEligible ? redeemPoints : 0,
// //             loyaltySchemeId: loyaltyEligible ? (loyalty?.schemeId || '') : '',
// //           },
// //         }),
// //       });
// //       const data = await response.json();
// //       if (!response.ok) throw new Error(data.error || 'Unable to save POS invoice');
// //       /* billed - the refresh copy of this bill must not come back */
// //       try { if (draftKey) window.localStorage.removeItem(draftKey); } catch { /* nothing kept */ }
// //       setShowMultiplePay(false);
// //       /* straight to the receipt, ready to print (user, 12-10-2026); its
// //          Close button returns to the POS list as before */
// //       router.push(data.id ? '/admin/transaction/sell/pos/print/' + data.id : '/admin/transaction/sell/pos');
// //     } catch (error) {
// //       submittingRef.current = false;
// //       setSubmitting(false);
// //       setMsg(error.message);
// //     }
// //   }

// //   return (
// //     <div className="pos-till fixed inset-0 z-50 flex flex-col overflow-auto bg-white">
// //       {/* TOP AREA (user, 21-10-2026): the scanned item's photo moved out of
// //           the header into its own column on the right, spanning the header
// //           and the date / customer row, so it can be shown bigger.
// //           (user, 27-10-2026) the three rows spread evenly down the photo's
// //           height, so there is no empty gap under the Cash row - layout only */}
// //       <div className="flex items-stretch"><div className="flex min-w-0 flex-1 flex-col justify-evenly pb-2">
// //       <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-[13.5px]">{/* The till fills the screen and has no sidebar, so without this the only
// //           way out is the browser's own Back. It goes to the POS list - the
// //           screen whose ADD button opens this one - and carries the scope so the
// //           list lands on the same business, location and year. */}<button type="button" aria-label="Back to POS list" title="Back to POS list" className="flex h-8 w-9 items-center justify-center rounded border border-line bg-white text-ink hover:bg-pillgrey" onClick={() => router.push(`/admin/transaction/sell/pos?business=${business || ''}&location=${location || ''}&finYear=${finYear || ''}`)}><Icon name="back" size={16} /></button><span className="text-inkmuted">Business:</span><select className="f-input w-64 disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" value={business} disabled={isCompanyLocked} onChange={(e) => changeBusiness(e.target.value)}><option value="">Select business</option>{businesses.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><span className="text-inkmuted">Location:</span><select className="f-input w-64 disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" value={location} onChange={(e) => changeLocation(e.target.value)} disabled={!business || isLocationLocked}><option value="">Select location</option>{locations.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><span className="flex items-center gap-1.5 whitespace-nowrap text-cell">{timeStr}</span>{/* calculator sits beside the clock */}<div className="relative"><button type="button" aria-label="Calculator" title="Calculator" className={'flex h-8 w-9 items-center justify-center rounded ' + (showCalc ? 'bg-[#dbe6f7] text-brand' : 'bg-brand text-white')} onClick={() => setShowCalc((v) => !v)}><Icon name="calculator" size={15} /></button>{showCalc && <Calculator onClose={() => setShowCalc(false)} />}</div>{canReadMasterStockReport && (/* Main Reports, in a tab of its own so the bill in progress stays put */<button type="button" title="Main Reports - Master Stock Report" className="flex h-8 items-center gap-1.5 rounded bg-brand px-2.5 text-[12.5px] font-semibold text-white hover:opacity-90" onClick={() => window.open('/admin/report/master-stock-report', '_blank')}><Icon name="chart" size={14} /> Main Reports</button>)}{/* last bill number (user, 21-10-2026) */}<span className="flex h-8 items-center rounded border border-line bg-[#f3f4f6] px-2.5 text-[12.5px] font-semibold text-ink" title="Last bill number">Last Bill:&nbsp;<span className="text-brand">{lastBillNo || '-'}</span></span><span className="flex-1" />{/* The four buttons that sat after the Calculator - refresh, register,
// //           ledger and a chevron - are gone. They carried no onClick at all, so
// //           every one of them was a dead control: it looked pressable and did
// //           nothing. The Calculator above is the only one of the five that was
// //           ever wired, and it stays. */}</div>
// //       <div className={'grid grid-cols-1 gap-2 px-4 ' + ((canReadSalesPerson && canReadCustomer) ? 'md:grid-cols-[1fr_1fr_0.85fr_0.7fr]' : (canReadSalesPerson || canReadCustomer) ? 'md:grid-cols-[1fr_1fr_0.7fr]' : 'md:grid-cols-[1fr_0.7fr]')}><input className="f-input" type="date" value={saleDate} onChange={(e) => setSaleDate(e.target.value)} />{canReadSalesPerson && <MultiSelect mode="single" options={salesPeople} value={salesPerson} placeholder="Sales Person" onChange={pickHeaderSalesPerson} />}{canReadCustomer && <div className="flex items-center gap-2"><div className="min-w-0 flex-1"><MultiSelect mode="single" options={customerOptions} value={customer} placeholder="Walk-in Customer / phone number" filterLocally={false} onSearch={setCustomerSearch} onChange={selectCustomer} /></div></div>}<input className="f-input" value={cashier} readOnly /></div>
// //       <div className="mt-2 grid grid-cols-1 items-center gap-2 px-4 md:grid-cols-[1fr_1.5fr_1fr_auto]"><select className="f-input" value={payMode} onChange={(e) => setPayMode(e.target.value)}>{PAYMENT_MODES.map((mode) => <option key={mode}>{mode}</option>)}</select><div className="relative"><input ref={scanRef} data-scan-target="" className="f-input" placeholder="Scan barcode, or type a product name / SKU" value={code} /* typed in CAPITALS (user, 26-10-2026) - the screen only showed capitals, the value stayed as typed */ onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => { if (['Enter', 'F9', 'Tab'].includes(e.key)) { e.preventDefault(); scan(); } }} />{scanBusy && <span className="absolute right-2 top-2 text-[11px] text-inkmuted">checking...</span>}{itemSuggestions.length > 0 && <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-auto rounded border border-line bg-white shadow-lg">{itemSuggestions.map((item) => <button type="button" key={item._id} className="flex w-full items-center gap-2 border-b border-line px-3 py-2 text-left text-[12px] hover:bg-[#f4f7fb]" onClick={() => addBarcodeItem(item)}><ProductImage src={item.productImageUrl} alt={item.itemId || item.itemCode} size={44} /><span className="min-w-0 flex-1"><b className="block truncate">{item.itemId || item.description || item.itemCode}</b><span className="text-inkmuted">{item.barcodeNo} · RSP {money(item.rsp)}{item.availableQty ? ' · ' + item.availableQty + ' ' + (item.uom || '') + ' avail' : ''}</span></span></button>)}</div>}</div><select className="f-input disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" value={counter} disabled={counterLocked} title={counterLocked ? 'Your assigned cash counter' : undefined} onChange={(e) => setCounter(e.target.value)}><option value="">Select Cash Counter</option>{counterChoices.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><div className="flex items-center gap-3 whitespace-nowrap"><button type="button" className="btn bg-danger px-2 py-1 text-white disabled:opacity-50" title={!canPosReturn ? 'Requires POS Return permission' : (editId ? 'Return or exchange items from this invoice' : 'Process a customer return against a previous bill')} disabled={permsReady && !canPosReturn} onClick={() => { if (!canPosReturn) { setMsg('You do not have permission to process POS returns.'); beep('err'); return; } if (editId) { setReturnModalExchangeHint(false); setShowReturnModal(true); return; } const activeCode = activeRow !== null ? (items[activeRow]?.barcodeNo || '') : ''; const qs = new URLSearchParams({ business: business || '', location: location || '', finYear: finYear || '' }); if (customer && customer !== 'walkin') qs.set('customer', customer); if (activeCode) qs.set('barcode', activeCode); const w = window.open(`/admin/transaction/sell/pos-return/add?${qs}`, '_blank'); if (w) { try { w.opener = null; } catch { /* cross-origin */ } } }}><Icon name="undo" size={13} /> Return / Refund</button><label className={'flex items-center gap-1 ' + (permsReady && !canPosReturn ? 'cursor-not-allowed opacity-50' : 'cursor-pointer')} title={!canPosReturn ? 'Requires POS Return permission' : (editId ? 'Return an item from this invoice and start a new exchange sale' : 'Take goods back against a previous bill')}><input type="checkbox" disabled={permsReady && !canPosReturn} checked={isExchange} onChange={(e) => { if (!canPosReturn) { setMsg('You do not have permission to process POS returns / exchanges.'); beep('err'); return; } if (editId) { setReturnModalExchangeHint(true); setShowReturnModal(true); return; } setIsExchange(e.target.checked); setExchangePick(null); setExchangeInvoiceId(''); setExchangeParentNo(''); setExchangeReturnId(''); setExchangeReturnNo(''); }} /> Exchange</label></div></div>
// //       </div>{selectedProduct && <div className="flex shrink-0 flex-col items-center justify-center gap-1 border-l border-line px-4 py-2"><ProductImage src={selectedProduct.image} alt={selectedProduct.name} size={170} width={300} onOpen={() => setPreviewImage({ src: selectedProduct.image, alt: selectedProduct.name })} /><span className="max-w-[300px] truncate text-[12px] font-semibold">{selectedProduct.barcode || selectedProduct.code}</span></div>}</div>
// //       {/* The customer summary strip that used to sit here - name, contact id,
// //           phone, Bills / Spent / Last, and an expandable purchase history - has
// //           been taken out at the counter's request. Picking a customer now only
// //           fills the picker above.

// //           CustomerProfilePanel itself is untouched and still used elsewhere;
// //           removing the render also stops the /api/customer/<id>/history call it
// //           made on every customer change, which is why the row used to sit on
// //           "Loading history..." for a moment. */}
// //       {previewImage && <div className={'fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-6' + (previewImage.hover ? ' pointer-events-none' : '')} onClick={() => setPreviewImage(null)}><div className="relative max-h-[70vh] max-w-2xl rounded bg-white p-2 shadow-2xl" onClick={(e) => e.stopPropagation()}>{!previewImage.hover && <button type="button" aria-label="Close image preview" className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white" onClick={() => setPreviewImage(null)}><Icon name="x" size={16} /></button>}<img src={previewImage.src} alt={previewImage.alt} className="max-h-[65vh] max-w-[60vw] object-contain" /></div></div>}
// //       {editId && (
// //         <div className="mx-4 mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-[#bfd7ff] bg-[#eef5ff] px-3 py-2 text-[12.5px] text-ink">
// //           <div>
// //             <b>Editing Invoice {editMeta?.invoiceNo || editId}</b>
// //             <span className="ml-2 text-inkmuted">Only prices, discounts &amp; notes save directly. Click <b>Return / Refund</b> or <b>Exchange</b> above to process product returns cleanly.</span>
// //             {editMeta?.returns?.length > 0 && (
// //               <span className="ml-2 font-medium text-[#92400e]">
// //                 · Returns: {editMeta.returns.map((r) => `${r.invoiceNo} (${money(r.refundAmount)})`).join(', ')}
// //               </span>
// //             )}
// //           </div>
// //           {canPosReturn && (
// //             <div className="flex items-center gap-2">
// //               <button type="button" className="btn h-7 bg-danger px-2 text-[12px] text-white" onClick={() => { setReturnModalExchangeHint(false); setShowReturnModal(true); }}>
// //                 <Icon name="undo" size={12} /> Process Return
// //               </button>
// //               <button type="button" className="btn h-7 bg-[#2563a9] px-2 text-[12px] text-white" onClick={() => { setReturnModalExchangeHint(true); setShowReturnModal(true); }}>
// //                 <Icon name="shuffle" size={12} /> Exchange Item
// //               </button>
// //             </div>
// //           )}
// //         </div>
// //       )}
// //       {!editId && (isExchange || exchangeReturnId) && (exchangeParentNo || exchangeReturnNo) && (
// //         <div className="mx-4 mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-[#fde68a] bg-[#fffbeb] px-3 py-2 text-[12.5px] text-[#92400e]">
// //           <div>
// //             <b>Exchange Mode</b>
// //             {exchangeParentNo && <span> · Returning from <b>{exchangeParentNo}</b></span>}
// //             {exchangeReturnNo && <span> · Credit Note <b>{exchangeReturnNo}</b></span>}
// //             <span className="ml-2">Scan new replacement products; saving creates a new linked exchange invoice without overwriting the original bill.</span>
// //           </div>
// //         </div>
// //       )}
// //       {msg && <div className="mx-4 mt-2 flash flash-err whitespace-pre-line">{msg}</div>}
// //       <div className="mt-3 flex-1 overflow-x-auto px-4"><table className="dt"><thead><tr>{['Sl. No.', 'Stock', 'Barcode', 'Print Description', 'Item Code', 'HSN', 'GST%', 'Qty', 'RSP Price', 'Disc %', 'Disc Amt', 'Net Amount', ...(canReadSalesPerson ? ['Sales Person'] : []), 'Image', ''].map((heading) => <th key={heading} className={'!whitespace-normal !leading-tight' + (heading === 'Sl. No.' ? ' !w-12 !px-1.5 !text-center' : '') + (heading === 'Print Description' ? ' !w-[250px]' : '') + (heading === 'Qty' ? ' !w-[180px]' : '')}>{heading}</th>)}</tr></thead><tbody>{rows.length === 0 ? <tr><td colSpan={canReadSalesPerson ? 15 : 14} className="dt-empty">No Items Added</td></tr> : rows.map((row, index) => <tr key={`${row.itemId}-${index}`} className={'cursor-pointer ' + (index === activeRow ? '!bg-[#ffe08a] outline outline-2 -outline-offset-2 outline-[#e0a800]' : '!bg-[#FFF3CD]')} onClick={() => { setSelectedProduct(row); setActiveRow(index); }}><td className={'!w-12 !px-1.5 !text-center'}>{index + 1}</td><td>{/* ONE STOCK COLUMN, two ticks. They were two columns headed Stock Issue and Stock Addition, which read as two unrelated settings when they are one question with two answers - and the pair is already exclusive, so ticking Add clears Issue. Nothing about that changed here; this is the same two checkboxes and the same handler under one heading. The click guard moves to the wrapper so it still covers both, and now the labels too - a label click must tick the box, not select the row behind it. */}<span className="flex items-center justify-center gap-3" onClick={(e) => e.stopPropagation()}><label className={'flex items-center gap-1 leading-none ' + (stockAdjustable(row) ? 'cursor-pointer' : 'cursor-not-allowed opacity-40')} title={row.isReturn ? 'Exchange item - stock is locked' : !canAdjustStock ? 'Stock adjustment requires Adjust Stock permission' : undefined}><input type="checkbox" disabled={!stockAdjustable(row)} checked={!!row.stockIssue} onChange={(e) => setStockFlag(index, 'stockIssue', e.target.checked)} /></label><button type="button" className={'-ml-2 inline-flex items-center text-danger ' + (stockAdjustable(row) ? 'cursor-pointer' : 'cursor-not-allowed opacity-40')} disabled={!stockAdjustable(row) || row.isReturn || Number(row.qty || 0) <= 0.25} title="Subtract 0.25 from Qty" aria-label="Subtract 0.25 from quantity" onClick={() => { const next = roundStepQty(Number(row.qty || 0) - 0.25, 2); const val = (next < 0.25 ? 0.25 : next).toFixed(2); updateItem(index, 'qty', val); reportStockPress(row, row.qty, val); }}><Icon name="minus" size={14} stroke={2.5} /></button><label className={'flex items-center gap-1 leading-none ' + (stockAdjustable(row) ? 'cursor-pointer' : 'cursor-not-allowed opacity-40')} title={row.isReturn ? 'Exchange item - stock is locked' : !canAdjustStock ? 'Stock adjustment requires Adjust Stock permission' : undefined}><input type="checkbox" disabled={!stockAdjustable(row)} checked={!!row.stockAddition} onChange={(e) => setStockFlag(index, 'stockAddition', e.target.checked)} /></label><button type="button" className={'-ml-2 inline-flex items-center text-okgreen ' + (stockAdjustable(row) ? 'cursor-pointer' : 'cursor-not-allowed opacity-40')} disabled={!stockAdjustable(row) || row.isReturn} title="Add 0.25 to Qty" aria-label="Add 0.25 to quantity" onClick={() => { const val = roundStepQty(Number(row.qty || 0) + 0.25, 2).toFixed(2); updateItem(index, 'qty', val); reportStockPress(row, row.qty, val); }}><Icon name="plus" size={14} stroke={2.5} /></button></span></td><td className={row.isReturn ? '!text-danger font-semibold' : undefined}>{row.barcode || row.barcodeNo || '-'}</td><td>{row.description || row.printDescription || row.name || '-'}</td><td>{row.itemCode || (row.code && row.code !== (row.description || row.printDescription || row.name || '') ? row.code : '') || '-'}</td><td>{row.hsn}</td><td>{gstPct(row.gst)}</td><td>{(() => { const cfg = posQtyConfig(row); const closing = row.closing; const known = closing !== undefined && closing !== null; const numQty = Number(row.qty || 0); const over = !row.isReturn && known && numQty > Number(closing); const atMin = numQty <= cfg.min; return (<div className="flex flex-col items-center gap-1" onClick={(e) => e.stopPropagation()}><div className="flex items-center justify-center gap-1"><button type="button" aria-label="Decrease quantity" title={atMin ? `Minimum quantity is ${cfg.min} ${cfg.unit}` : `Decrease by ${cfg.step} ${cfg.unit}`} className="inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded border border-[#dc2626] bg-[#dc2626] text-[15px] font-bold leading-none text-white transition-colors hover:border-[#b91c1c] hover:bg-[#b91c1c] active:bg-[#991b1b] focus:outline-none focus:ring-2 focus:ring-red-400 disabled:cursor-not-allowed disabled:border-[#f87171] disabled:bg-[#f87171] disabled:opacity-60" disabled={atMin || row.isReturn} onClick={() => updateItem(index, 'qty', stepPosQty(row.qty, -1, row))}>−</button><input data-qty-row={index} disabled={!!row.isReturn} title={row.isReturn ? 'Exchange item - quantity is locked' : undefined} className={'f-input w-16 text-center disabled:cursor-not-allowed disabled:bg-[#f3f4f6]' + (over ? ' border-[#d97706] bg-[#fffbeb] font-semibold text-[#92400e]' : '')} /* MTR lines take decimals - 0.25, 0.50, 12.75; a text box with the decimal keypad, filtered below */ type={cfg.allowDecimal ? 'text' : 'number'} inputMode={cfg.allowDecimal ? 'decimal' : undefined} min={String(cfg.min)} step={String(cfg.step)} value={row.qty} onWheel={(e) => e.currentTarget.blur()} onFocus={(e) => e.target.select()} onBlur={() => { if (String(row.qty ?? '').trim() === '' || !(Number(row.qty) > 0)) updateItem(index, 'qty', fallbackPosQty(row)); }} /* Enter finishes the quantity and hands the cursor back to the scan box for the next barcode. A box left empty falls back to 1 so a line cannot bill at zero. */ onKeyDown={(e) => { if (e.key !== 'Enter') return; e.preventDefault(); if (String(row.qty ?? '').trim() === '' || !(Number(row.qty) > 0)) updateItem(index, 'qty', fallbackPosQty(row)); scanRef.current?.focus(); }} /* Manual entry allows any positive qty (including > closing ERP stock for physically verified stock) without negative values. */ onChange={(e) => { const v = e.target.value; if (cfg.allowDecimal) { if (/^\d*\.?\d{0,2}$/.test(v)) updateItem(index, 'qty', v.startsWith('.') ? '0' + v : v); return; } updateItem(index, 'qty', v === '' ? '' : (Number(v) < 1 ? 1 : v)); }} /><button type="button" aria-label="Increase quantity" title={`Increase by ${cfg.step} ${cfg.unit}`} className="inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded border border-[#16a34a] bg-[#16a34a] text-[15px] font-bold leading-none text-white transition-colors hover:border-[#15803d] hover:bg-[#15803d] active:bg-[#166534] focus:outline-none focus:ring-2 focus:ring-green-400 disabled:cursor-not-allowed disabled:opacity-50" disabled={!!row.isReturn} onClick={() => updateItem(index, 'qty', stepPosQty(row.qty, 1, row))}>+</button></div><span className="text-[11px] text-inkmuted">{known ? `Closing: ${closing} ` : ''}{cfg.unit}</span>{over && (<span role="status" className="max-w-[175px] rounded bg-[#fef3c7] px-1.5 py-0.5 text-center text-[10px] font-medium leading-tight text-[#92400e]">⚠ Billing quantity exceeds ERP closing stock. Please verify physical stock.</span>)}</div>); })()}</td><td><input className="f-input w-full min-w-0 disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="number" min="0" step="1" disabled={!!row.isReturn} title={row.isReturn ? 'Exchange item - RSP price is locked' : undefined} value={row.rsp === '' ? '' : Math.trunc(Number(row.rsp || 0))} onWheel={(e) => e.currentTarget.blur()} /* whole rupees - anything after the point is dropped as it is typed */ onChange={(e) => { const v = e.target.value; updateItem(index, 'rsp', v === '' ? '' : Math.max(0, Math.trunc(Number(v)))); }} /></td><td><input className="f-input w-full min-w-0 disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="number" min="0" max="100" step="1" disabled={discountLocked || !!row.isReturn} title={row.isReturn ? 'Exchange item - discount is locked' : discountLocked ? 'Discount requires an authorized role' : undefined} value={row.discountPct === '' ? '' : Math.trunc(Number(row.discountPct || 0))} onWheel={(e) => e.currentTarget.blur()} /* a discount over 100% turns the line NEGATIVE - the bill then pays the customer. Clamped here as well as with max= because max only stops the spinner, not typing or pasting. */ onChange={(e) => { const v = e.target.value; updateItem(index, 'discountPct', v === '' ? '' : Math.min(100, Math.max(0, Math.trunc(Number(v))))); }} /></td><td>{money(row.discountAmount)}</td><td className={row.isReturn ? '!text-danger font-semibold' : undefined}>{money(row.lineTotal)}</td>{canReadSalesPerson && <td><select className="f-input min-w-35" value={row.salesPerson || ''} onChange={(e) => { updateItem(index, 'salesPerson', e.target.value); /* the row's pick shows at the top too (user, 21-10-2026) */ if (e.target.value) setSalesPerson(e.target.value); }}><option value="">Select...</option>{salesPeople.map((person) => <option key={person.value} value={person.value}>{person.label}</option>)}</select></td>}<td onMouseEnter={() => row.image && setPreviewImage({ src: row.image, alt: row.name, hover: true })} onMouseLeave={() => setPreviewImage((p) => (p && p.hover ? null : p))}><ProductImage src={row.image} alt={row.name} size={56} onOpen={() => { setSelectedProduct(row); setPreviewImage({ src: row.image, alt: row.name, hover: false }); }} /></td><td><button type="button" className="act-btn bg-danger" onClick={(e) => { e.stopPropagation(); setItems((current) => current.filter((_, itemIndex) => itemIndex !== index)); setActiveRow((a) => (a === null || a === index ? null : a > index ? a - 1 : a)); if (selectedProduct?.itemId === row.itemId) setSelectedProduct(null); }}><Icon name="x" size={12} /></button></td></tr>)}</tbody></table></div>
      
// //       <div className="border-t border-line px-4 pt-2">{/* TWO SIDES: the bill totals and the discount / shipping boxes on the LEFT, loyalty on the RIGHT */}<div className="flex flex-col gap-4 md:flex-row md:items-start"><div className="min-w-0 flex-1"><div className="grid grid-cols-2 gap-2 text-[13px] md:grid-cols-6"><div><div className="text-cell">Qty</div><div>{qty}{rows.length > 0 && <span className="ml-2 text-[12px] text-inkmuted">(Pcs {qtyPc} · Mtrs {qtyMtr})</span>}</div></div><div><div className="text-cell">Bill Value</div><div>{money(rows.reduce((sum, row) => sum + (row.isReturn ? -1 : 1) * Number(row.rsp || 0) * Number(row.qty || 0), 0))}</div></div><div><div className="text-cell">Total Discount</div><div>{money(rows.reduce((sum, row) => sum + row.discountAmount, 0))}</div></div><div><div className="text-cell">Sub Total</div><div>{money(billValue)}</div></div>
      
      
// //       {/* sagar */}
// //       {/* <div><div className="text-cell">Tax</div><div>{money(tax)}</div></div> */}
      
// //       {/* new code without tax add on top of bill value */}
// //       <div><div className="text-cell">Taxable Amt</div><div>{money(taxableAmount)}</div><div className="text-[11px] text-danger">Tax: {money(tax)} (inclusive)</div></div>
      
// //       <div><div className="text-cell">Net Amount</div><div className="font-bold text-danger">{money(netAmount)}</div></div></div><div className="mt-2 grid grid-cols-2 gap-2 text-[13px] md:grid-cols-6"><div><div className="text-cell">Line Wise Discount %</div><input className="f-input disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="number" min="0" max="100" step="0.01" disabled={discountLocked} title={discountLocked ? 'Discount requires an authorized role' : undefined} value={lineDiscPct} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => applyLineDiscountPct(e.target.value)} /></div><div><div className="text-cell">Line Wise Discount Amt</div><input className="f-input disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="number" min="0" step="0.01" disabled={discountLocked} title={discountLocked ? 'Discount requires an authorized role' : undefined} value={lineDiscAmt} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => applyLineDiscountAmt(e.target.value)} /></div><div className="flex items-center gap-2"><span className="text-cell">Shipping</span><button type="button" className="font-semibold text-brand underline" onClick={() => { setShippingDraft(String(shipping || 0)); setShowShipping(true); }}>( + ) {money(shipping)}</button></div></div></div><div className="shrink-0 md:w-[420px]">{/* LOYALTY, on the right-hand side of the footer, beside the bill
// //               totals rather than in a row beneath them.

// //               Renders only where loyalty is switched on for the business, so a
// //               till that has never configured it looks exactly as it did. */}
// //           {loyalty && canReadCustomer && (
// //             <div className="text-[12.5px] md:text-right">
// //               {customer === 'walkin' ? (
// //                 /* Nobody to credit. Said plainly rather than hidden, so the
// //                    cashier knows the points are there to be had if they name
// //                    the customer before taking the money. */
// //                 <span className="text-inkmuted">Select a customer to earn or redeem points.</span>
// //               ) : !loyaltyEligible ? (
// //                 <div className="inline-flex items-center gap-1.5 rounded-md border border-[#f8cfcc] bg-[#fdeeed] px-2.5 py-1 text-[12px] font-semibold text-[#c5302a]">
// //                   <Icon name="x" size={13} stroke={2.2} />
// //                   <span>{loyalty.reason || 'Loyalty Points Not Applicable for This Customer Type'}</span>
// //                 </div>
// //               ) : (
// //                 <>
// //                   <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-0.5">
// //                     <span className="text-inkmuted">
// //                       {loyalty.name} - Balance: <b className="text-ink">{loyalty.balance} pts</b>
// //                       {Number(loyalty.balanceValue || 0) > 0 && ' (' + money(loyalty.balanceValue) + ')'}
// //                     </span>
// //                     {/* available now vs pending - under "Redeem From Next
// //                         Day" today's earnings sit out of the redeemable figure
// //                         until the business's next day */}
// //                     {loyalty.redeemablePoints != null && Number(loyalty.redeemablePoints) !== Number(loyalty.balance) && (
// //                       <span className="text-inkmuted">
// //                         Redeemable: <b className="text-ink">{loyalty.redeemablePoints} pts</b>
// //                       </span>
// //                     )}
// //                     {Number(loyalty.todayLockedPoints || 0) > 0 && (
// //                       <span className="text-warnyellow">
// //                         {loyalty.todayLockedPoints} pts pending - available from tomorrow
// //                       </span>
// //                     )}
// //                     {earnPreview > 0 && (
// //                       <span className="text-okgreen">Earns {earnPreview} pts on this bill</span>
// //                     )}
// //                     {/* the sum spelled out, so the closing figure can be
// //                         checked rather than taken on trust */}
// //                     <span className="text-inkmuted">
// //                       After bill: {loyalty.balance}
// //                       {redeemPoints > 0 && ' - ' + redeemPoints}
// //                       {earnPreview > 0 && ' + ' + earnPreview}
// //                       {' = '}<b className="text-ink">{balanceAfterBill} pts</b>
// //                     </span>
// //                   </div>

// //                   <div className="mt-1 flex flex-wrap items-center justify-end gap-2">
// //                     {maxRedeem > 0 ? (
// //                       <>
// //                         <span className="text-cell">Redeem Pts</span>
// //                         <input
// //                           className="f-input h-7 w-20 py-0 text-center"
// //                           type="number"
// //                           min="0"
// //                           max={maxRedeem}
// //                           value={redeemPoints || ''}
// //                           onWheel={(e) => e.currentTarget.blur()}
// //                           /* clamped here as well as with max=, which only
// //                              limits the spinner - typing or pasting walks
// //                              straight past it */
// //                           onChange={(e) => {
// //                             const v = Math.floor(Number(e.target.value) || 0);
// //                             setRedeemPoints(Math.min(maxRedeem, Math.max(0, v)));
// //                           }}
// //                         />
// //                         {redeemAmount > 0 && (
// //                           <span className="font-semibold text-okgreen">- {money(redeemAmount)}</span>
// //                         )}
// //                         <span className="text-inkmuted">(max {maxRedeem})</span>
// //                         <button
// //                           type="button"
// //                           className="btn h-7 px-2 text-[12px]"
// //                           onClick={() => setRedeemPoints(maxRedeem)}
// //                         >
// //                           Use all
// //                         </button>
// //                       </>
// //                     ) : (
// //                       <span className="text-inkmuted">{loyalty.reason || 'Nothing to redeem on this bill.'}</span>
// //                     )}
// //                   </div>
// //                 </>
// //               )}
// //             </div>
// //           )}</div></div></div>
// //       <div className="mt-2 flex flex-wrap items-center gap-3 bg-[#eef1f7] px-4 py-3"><button type="button" className="btn bg-[#17a2b8] text-white disabled:opacity-50" disabled={holding} onClick={holdBill}><Icon name="register" size={14} /> {holding ? 'Holding...' : 'Hold'}</button><button type="button" className="btn bg-[#6b7280] text-white disabled:opacity-50" disabled={!holds.length} onClick={() => setShowHolds(true)}><Icon name="register" size={14} /> Held ({holds.length})</button><button type="button" className="btn bg-[#2563a9] text-white" onClick={openPay}><Icon name="register" size={14} /> Multiple Pay</button><span className="text-[15px] font-bold">Total Payable: <span className="text-okgreen">{money(payableAfterPoints)}</span>{redeemAmount > 0 && <span className="ml-2 text-[12px] font-normal text-inkmuted">(net {money(netAmount)} - loyalty {money(redeemAmount)})</span>}</span><button type="button" className="btn bg-[#f2a19b] text-white" onClick={clearTill}><Icon name="x" size={14} /> Clear Screen</button><span className="flex-1" /><button type="button" className="btn btn-primary" onClick={() => router.push('/admin/transaction/sell/pos')}>Recent Transactions</button></div>
// //       {showMultiplePay && <MultiplePayDialog totalItems={qty} /* WHAT IS LEFT TO COLLECT, not the value of the goods. Redeemed points are a payment the server adds on top of whatever is taken here (see app/api/sell-pos/route.js), so handing this the full figure would have the cashier collect 1000 in cash on a 1000 bill already part-settled by 300 points - and the customer would pay 1300. */ totalPayable={payableAfterPoints} initialPayments={editId ? (editMeta?.payments || []) : []} initialSellNote={editId ? (editMeta?.sellNote || '') : ''} initialStaffNote={editId ? (editMeta?.staffNote || '') : ''} initialSalesChannel={editId ? (editMeta?.salesChannel || '') : ''} onClose={() => setShowMultiplePay(false)} onSubmit={submitPayment} saving={submitting} />}

// //       {showReturnModal && editId && (
// //         <PosInvoiceReturnModal
// //           invoiceId={editId}
// //           business={business}
// //           location={location}
// //           finYear={finYear}
// //           initialBarcode={activeRow !== null ? (items[activeRow]?.barcodeNo || items[activeRow]?.barcode || '') : ''}
// //           startAsExchange={returnModalExchangeHint}
// //           onClose={() => setShowReturnModal(false)}
// //           onReturnCompleted={(result) => {
// //             reloadEditMeta(editId);
// //             setMsg(`Return processed: Credit Note ${result.invoiceNo} (${money(result.refundAmount)}). Stock restored.`);
// //           }}
// //           onStartExchange={({ invoice, selectedLines, reason }) => {
// //             setShowReturnModal(false);
// //             setEditMeta(null);
// //             setIsExchange(true);
// //             setExchangeInvoiceId(invoice._id);
// //             setExchangeParentNo(invoice.invoiceNo || '');
// //             setExchangeReturnId('');
// //             setExchangeReturnNo('');
// //             setExchangeReason(reason || 'Exchange');
// //             setSaleDate(new Date().toISOString().slice(0, 10));
// //             const nextReturnItems = selectedLines.map((l) => ({
// //               itemId: l.itemId || l.barcodeNo,
// //               barcodeNo: l.barcodeNo,
// //               barcode: l.barcodeNo,
// //               code: l.itemCode || '',
// //               itemCode: l.itemCode || '',
// //               name: l.itemName || l.description || l.itemCode || '',
// //               itemName: l.itemName || '',
// //               description: l.description || l.itemName || '',
// //               hsn: l.hsn || '',
// //               gst: Number(l.gst || 0),
// //               uom: l.uom || '',
// //               uomType: l.uomType || '',
// //               qty: Number(l.returnQty),
// //               closing: Number(l.availableQty ?? l.soldQty ?? l.returnQty),
// //               rsp: Number(l.rsp ?? l.rate ?? 0),
// //               rate: Number(l.rate ?? l.rsp ?? 0),
// //               discountPct: Number(l.discountPct || 0),
// //               salesPerson: canReadSalesPerson ? (l.salesPerson || salesPerson || '') : '',
// //               image: l.image || '',
// //               isReturn: true,
// //             }));
// //             scannedRef.current = [];
// //             setItems(nextReturnItems);
// //             setActiveRow(null);
// //             setSelectedProduct(nextReturnItems[0] || null);
// //             const qs = new URLSearchParams({
// //               business: business || '',
// //               location: location || '',
// //               finYear: finYear || '',
// //             });
// //             router.replace(`/admin/pos/add?${qs}`);
// //             setMsg(`Exchange started for ${invoice.invoiceNo}. Scan new replacement products and submit payment to save the new exchange invoice.`);
// //             scanRef.current?.focus();
// //           }}
// //         />
// //       )}

// //       {/* Add Shipping Charge. Save commits the draft onto the bill; closing or
// //           clicking the backdrop leaves the previous charge untouched. */}
// //       {/* Which past sale is this piece coming back from? Opened by scanning in
// //           exchange mode; picking a row runs the return scan against that sale. */}
// //       {exchangePick && (
// //         <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/40 p-4 pt-20" onClick={() => setExchangePick(null)}>
// //           <div className="w-full max-w-3xl rounded-lg bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
// //             <div className="flex items-center justify-between border-b border-line px-4 py-3">
// //               <h2 className="text-[15px] font-semibold">Recent sales of {exchangePick.code}</h2>
// //               <button type="button" aria-label="Close" className="flex h-7 w-7 items-center justify-center rounded-full bg-danger text-white" onClick={() => setExchangePick(null)}><Icon name="x" size={14} /></button>
// //             </div>
// //             <div className="max-h-[60vh] overflow-y-auto p-4">
// //               <table className="dt">
// //                 <thead><tr>{['', 'Invoice No', 'Date', 'Customer', 'Item', 'Qty', 'Amount'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
// //                 <tbody>
// //                   {exchangePick.rows.map((row) => (
// //                     <tr key={row._id}>
// //                       <td>
// //                         <button type="button" className="btn btn-primary px-2 py-1 disabled:opacity-50" disabled={exchangeBusy} onClick={() => takeExchangePick(row)}>
// //                           {exchangeBusy ? 'Working...' : 'Select'}
// //                         </button>
// //                       </td>
// //                       <td className="font-semibold">{row.invoiceNo || '-'}</td>
// //                       <td>{row.date ? new Date(row.date).toLocaleDateString('en-GB') : '-'}</td>
// //                       <td>{row.customerName}</td>
// //                       <td>{row.itemName || row.itemCode || '-'}</td>
// //                       <td>{row.qty}</td>
// //                       <td>{money(row.netAmount)}</td>
// //                     </tr>
// //                   ))}
// //                 </tbody>
// //               </table>
// //             </div>
// //           </div>
// //         </div>
// //       )}

// //       {showHolds && (
// //         <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/40 p-4 pt-20" onClick={() => setShowHolds(false)}>
// //           <div className="w-full max-w-3xl rounded-lg bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
// //             <div className="flex items-center justify-between border-b border-line px-4 py-3">
// //               <h2 className="text-[15px] font-semibold">Held Bills</h2>
// //               <button type="button" aria-label="Close" className="flex h-7 w-7 items-center justify-center rounded-full bg-danger text-white" onClick={() => setShowHolds(false)}><Icon name="x" size={14} /></button>
// //             </div>
// //             <div className="max-h-[60vh] overflow-y-auto p-4">
// //               <table className="dt">
// //                 <thead><tr>{['Held At', 'Customer', 'Items', 'Amount', 'Held By', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
// //                 <tbody>
// //                   {holds.length === 0
// //                     ? <tr><td colSpan="6" className="dt-empty">No held bills</td></tr>
// //                     : holds.map((h) => (
// //                       <tr key={h._id}>
// //                         <td>{h.holdNo}</td>
// //                         <td>{h.customerName || 'Walk-in Customer'}</td>
// //                         <td>{h.totalQty}</td>
// //                         <td>{money(h.totalAmount)}</td>
// //                         <td>{h.createdBy}</td>
// //                         <td>
// //                           <button type="button" className="btn btn-primary px-2 py-1" onClick={() => resumeHold(h._id)}>Resume</button>
// //                           <button type="button" className="act-btn ml-2 bg-danger" title="Discard" onClick={() => discardHold(h._id)}><Icon name="x" size={12} /></button>
// //                         </td>
// //                       </tr>
// //                     ))}
// //                 </tbody>
// //               </table>
// //             </div>
// //           </div>
// //         </div>
// //       )}

// //       {showShipping && (
// //         <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/40 p-4 pt-24" onClick={() => setShowShipping(false)}>
// //           <div className="w-full max-w-2xl rounded-lg bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
// //             <div className="flex items-center justify-between border-b border-line px-4 py-3">
// //               <h2 className="text-[15px] font-semibold">Add Shipping Charge</h2>
// //               <button type="button" aria-label="Close" className="flex h-7 w-7 items-center justify-center rounded-full bg-danger text-white" onClick={() => setShowShipping(false)}><Icon name="x" size={14} /></button>
// //             </div>
// //             <div className="flex items-center gap-2 p-4">
// //               <input
// //                 className="f-input flex-1"
// //                 type="number"
// //                 min="0"
// //                 step="0.01"
// //                 autoFocus
// //                 value={shippingDraft}
// //                 onWheel={(e) => e.currentTarget.blur()}
// //                 onChange={(e) => setShippingDraft(e.target.value)}
// //                 onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setShipping(Math.max(0, Number(shippingDraft || 0) || 0)); setShowShipping(false); } }}
// //               />
// //               <button type="button" className="btn btn-primary" onClick={() => { setShipping(Math.max(0, Number(shippingDraft || 0) || 0)); setShowShipping(false); }}>Save</button>
// //             </div>
// //           </div>
// //         </div>
// //       )}
// //       {showCustomerForm && canCreateCustomer && (
// //         <CustomerForm
// //           values={customerForm}
// //           setValues={setCustomerForm}
// //           typeOptions={customerTypes}
// //           typeLocked={false}
// //           onClose={closeCustomerForm}
// //           onSave={saveCustomer}
// //           saving={savingCustomer}
// //           error={customerFormError}
// //           existingMatch={existingCustomerMatch}
// //           onUseExisting={useExistingCustomer}
// //         />
// //       )}
// //     </div>
// //   );
// // }



// 'use client';

// import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
// import { useRouter, useSearchParams } from 'next/navigation';
// import Icon from '@/components/Icon';
// import Field from '@/components/Field';
// import MultiSelect from '@/components/MultiSelect';
// import ProductImage, { FallbackImg } from '@/components/ProductImage';
// import { useScanner, useBarcodeLookup, useScanSound } from '@/components/useScanner';
// import { useOptions } from '@/components/useOptions';
// import { useScope } from '@/components/ScopeContext';
// import MultiplePayDialog from '@/components/MultiplePayDialog';
// import PosShipmentControls from '@/components/PosShipmentControls';
// import PosInvoiceReturnModal from '@/components/PosInvoiceReturnModal';
// import SupplierImportPanel from '@/components/SupplierImportPanel';
// import { uomTypeOf, posQtyConfig, stepPosQty, fallbackPosQty, roundStepQty } from '@/lib/barcodeUnits';
// import { round2, roundRupee } from '@/lib/posRounding';
// import {
//   DEFAULT_SHIPMENT_DETAILS,
//   computeShipmentTotals,
//   isInterstatePosSupply,
//   providerDisplayLabel,
//   validateShipmentInput,
// } from '@/lib/posShipping';

// const PAYMENT_MODES = ['Cash', 'Credit', 'Export', 'COD'];
// /* Kept in step with the same list in components/MultiplePayDialog.jsx,
//    which is the one the dialog actually renders. */
// const MULTI_PAYMENT_METHODS = ['Cash', 'UPI/Card', 'Bank Deposit'];
// const CUSTOMER_DEFAULTS = {
//   typeId: '', businessType: 'Un-Registered', gstNo: '', businessName: '', shortName: '',
//   prefix: 'Mrs.', firstName: '', middleName: '', lastName: '', dob: '', gender: 'Female',
//   billingAddressLine1: '', billingAddressLine2: '',
//   /* the counter is in Bangalore, so that is the city nearly every walk-in customer gets.
//      Stored exactly as /api/cities returns it - the picker's value IS the city name,
//      and the list also holds 'Bangalore Urban' and 'Bangalore Rural', so the spelling has
//      to match the plain one or the box would open blank. State and Country stay empty,
//      exactly as they do when the city is picked by hand: only the Zip box fills those. */
//   billingCity: 'Bangalore', billingState: '',
//   billingCountry: '', billingDistrict: '', billingTaluk: '', billingZipCode: '',
//   billingMobile: '', billingAlternateContactNumber: '', billingLandline: '', billingFax: '',
//   billingEmail: '', billingEmail2: '', billingWebsiteUrl: '',
//   additionalDetails: '',
// };
// /* A title that states the customer's gender fills the Gender box for the
//    operator. Only the three that actually carry one are mapped: Dr., Prof.,
//    CA, Sr., Fr. and M/s. say nothing about gender (M/s. is a firm), so
//    choosing one of those leaves whatever the operator has already picked. */
// const GENDER_FOR_PREFIX = { 'Mr.': 'Male', 'Mrs.': 'Female', 'Ms.': 'Female' };

// /* The counter sells to walk-in shoppers far more often than to another
//    branch, so the Type box opens on Retail rather than on whichever type
//    happens to have been created first. Matched on the label because the ids
//    are per business; falls back to the old behaviour when no type is named
//    Retail. */
// const retailFirst = (types) => (
//   /* the stored "RETAIL" customer type displays as "E-COMM" (see
//      lib/contactTypeLabels.js) - match either spelling so the Type box still
//      opens on it */
//   (types.find((t) => /^\s*(retail|e-comm)\s*$/i.test(String(t.label || ''))) || types[0] || {}).value || ''
// );

// const money = (value) => {
//   const n = round2(value);
//   return Number.isInteger(n) ? String(n) : n.toFixed(2);
// };
// /* GST is a PERCENTAGE, not money, so it keeps a real fraction (2.5) and
//    loses only a pointless one (5, not 5.00) */
// const gstPct = (value) => String(Math.round(Number(value || 0) * 100) / 100);
// /* PCS or MTR for a bill line: its own uomType when the scan stored one,
//    otherwise read off the free-text UOM by uomTypeOf() */
// const unitLabel = (row) => {
//   const stored = String(row.uomType || '').trim().toUpperCase();
//   const kind = stored === 'PC' || stored === 'MTR' ? stored : uomTypeOf(row.uom);
//   return kind === 'MTR' ? 'MTR' : 'PCS';
// };
// const customerLabel = (customer) => {
//   const business = String(customer.businessName || '').trim();
//   const person = [customer.firstName, customer.middleName, customer.lastName]
//     .filter(Boolean).join(' ').trim();
//   const repeat = business && person.toLowerCase() === business.toLowerCase();
//   const baseName = [business, repeat ? '' : person].filter(Boolean).join(' ').trim() || 'Unnamed Customer';
//   const nameWithCode = customer.contactId ? `${baseName} (${customer.contactId})` : baseName;
//   return [nameWithCode, customer.billingMobile].filter(Boolean).join(' - ');
// };

// /* The read-only CustomerInfoPanel that used to live here has been replaced by
//    components/CustomerProfilePanel.jsx, which shows the same master fields on
//    its Details tab and adds the purchase and return history the counter
//    actually asks for. */

// /* Till calculator - the keypad popover the deployed POS has in its top bar.

//    Deliberately NOT eval(). The display is operator-typed text, and eval would
//    execute whatever ends up in it; this walks the tokens instead, so the worst a
//    malformed entry can do is show "Error". Two passes give * and / precedence
//    over + and -, which a plain left-to-right fold would get wrong (2+3*4=14,
//    not 20). */
// function calcEvaluate(expr) {
//   const tokens = String(expr).match(/(\d+\.?\d*|[+\-*/])/g);
//   if (!tokens || !tokens.length) return '';

//   const pass1 = [];
//   for (let i = 0; i < tokens.length; i += 1) {
//     const t = tokens[i];
//     if (t === '*' || t === '/') {
//       const left = Number(pass1.pop());
//       const right = Number(tokens[i + 1]);
//       i += 1;
//       pass1.push(t === '*' ? left * right : right === 0 ? NaN : left / right);
//     } else {
//       pass1.push(t);
//     }
//   }

//   let acc = Number(pass1[0]);
//   for (let i = 1; i < pass1.length; i += 2) {
//     const n = Number(pass1[i + 1]);
//     acc = pass1[i] === '+' ? acc + n : acc - n;
//   }
//   if (!Number.isFinite(acc)) return 'Error';
//   return String(Math.round(acc * 1e6) / 1e6);
// }

// const CALC_KEYS = [
//   ['C', '%', 'back', '/'],
//   ['7', '8', '9', '*'],
//   ['4', '5', '6', '-'],
//   ['1', '2', '3', '+'],
//   ['0', '.', '='],
// ];

// function Calculator({ onClose }) {
//   const [expr, setExpr] = useState('');

//   function press(key) {
//     if (key === 'C') { setExpr(''); return; }
//     if (key === 'back') { setExpr((e) => e.slice(0, -1)); return; }
//     if (key === '=') { setExpr((e) => calcEvaluate(e)); return; }
//     /* % reads as "of a hundred" on a till - 12% becomes 0.12 - rather than as
//        a remainder operator, which is what a cashier reaching for it means. */
//     if (key === '%') { setExpr((e) => (e ? String(Number(calcEvaluate(e)) / 100) : e)); return; }
//     setExpr((e) => e + key);
//   }

//   const keyClass = (key) => {
//     if (key === 'C') return 'bg-danger text-white';
//     if (key === '=') return 'col-span-2 bg-okgreen text-white';
//     if (['/', '*', '-', '+', '%', 'back'].includes(key)) return 'bg-[#6b7280] text-white';
//     return 'bg-pillgrey text-ink';
//   };

//   return (
//     <div className="absolute left-0 top-full z-[70] mt-1 w-64 rounded-lg border border-line bg-white p-3 shadow-pop" onClick={(e) => e.stopPropagation()}>
//       <div className="mb-2 flex items-center justify-between">
//         <span className="text-[13px] font-semibold">Calculator</span>
//         <button type="button" aria-label="Close" onClick={onClose}><Icon name="x" size={14} /></button>
//       </div>
//       <input
//         className="f-input mb-2 text-right text-[15px]"
//         value={expr}
//         onChange={(e) => setExpr(e.target.value.replace(/[^0-9.+\-*/]/g, ''))}
//         onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); press('='); } }}
//       />
//       <div className="grid grid-cols-4 gap-1.5">
//         {CALC_KEYS.flat().map((key) => (
//           <button
//             key={key}
//             type="button"
//             className={'h-9 rounded text-[14px] font-semibold ' + keyClass(key)}
//             onClick={() => press(key)}
//           >
//             {key === 'back' ? '⌫' : key}
//           </button>
//         ))}
//       </div>
//     </div>
//   );
// }

// /* The rest of the billing block, in the order the Customers page shows it.
//    City, Zip and Mobile are rendered separately above because they are not
//    plain text boxes - City is the searchable picker and Zip auto-fills the
//    address fields. */
// /* State, Country, District, Taluk and Fax are deliberately NOT here: the
//    counter does not type them, so the boxes only lengthened the dialog. Nor is
//    Landline, for the same reason.

//    They are hidden, not removed. Each one stays in CUSTOMER_DEFAULTS and is
//    still submitted, and the Zip Code box still fills state / country /
//    district / taluk from the pincode exactly as before - it just does it out
//    of sight now. The full Customer master screen still shows all of them, so
//    nothing is lost from a record created here. */
// const BILLING_ROWS = [
//   ['billingAddressLine1', 'Address Line 1'],
//   ['billingAddressLine2', 'Address Line 2'],
//   ['billingAlternateContactNumber', 'Alternate Contact'],
//   ['billingEmail', 'Email'],
//   ['billingEmail2', 'Email 2'],
//   ['billingWebsiteUrl', 'Website URL'],
// ];

// /* Names for the boxes the import can fill, used by the Excel preview table so
//    it can say "City" rather than "billingCity". Only the keys the panel is able
//    to produce need an entry. */
// const IMPORT_LABELS = {
//   gstNo: 'GST No', businessName: 'Business Name', shortName: 'Short Name',
//   businessType: 'Business Type', firstName: 'Name',
//   billingAddressLine1: 'Address Line 1', billingAddressLine2: 'Address Line 2',
//   billingCity: 'City', billingDistrict: 'District', billingState: 'State',
//   billingTaluk: 'Taluk', billingZipCode: 'Pin Code', billingCountry: 'Country',
//   billingMobile: 'Mobile', billingAlternateContactNumber: 'Alternate Contact',
//   billingLandline: 'Landline', billingFax: 'Fax',
//   billingEmail: 'Email', billingEmail2: 'Email 2', billingWebsiteUrl: 'Website URL',
// };

// /* The panel is written against the SUPPLIER form, which has boxes this dialog
//    does not, so what it hands back is translated before it is applied.

//    Two things have to happen, and both are about not writing a value the form
//    cannot show:

//    1. UNKNOWN KEYS ARE DROPPED. The panel fills pan, gstRegDate, gstType and
//       half a dozen other GST fields that only the supplier master holds. The
//       server would drop them anyway - QUICK_FIELDS in app/api/customer/route.js
//       is a whitelist - but leaving them in the form's state means the dialog is
//       carrying values it never shows and cannot save, which is how a field
//       quietly goes missing later.

//    2. BUSINESS TYPE IS RE-READ. The panel maps the portal's Constitution of
//       Business to the supplier dropdown's options - Proprietorship, LLP,
//       Private Limited and so on. THIS dialog offers two, Registered and
//       Un-Registered, so any of those would leave a required select showing
//       blank. A pasted GST result means the customer is registered by
//       definition, so that is what it is set to; without a GSTIN the operator's
//       own choice is left alone.

//    Everything else passes through untouched - the billing block lines up key
//    for key, including the four boxes this dialog hides but still submits. */
// const translateImport = (patch, blank) => {
//   const out = {};
//   Object.entries(patch).forEach(([key, value]) => {
//     if (!(key in blank)) return;
//     out[key] = value;
//   });
//   if (out.businessType !== undefined) {
//     delete out.businessType;
//   }
//   if (String(patch.gstNo || '').trim()) out.businessType = 'Registered';
//   return out;
// };

// function CustomerForm({
//   values, setValues, typeOptions, typeLocked = false, onClose, onSave, saving,
//   error = '', existingMatches = [], onUseExisting,
// }) {
//   const set = (key, value) => setValues((current) => ({ ...current, [key]: value }));
//   const text = (key, label, required) => (
//     <label className="f-label" key={key}>{label}
//       <input className="f-input" value={values[key] || ''} required={required}
//         onChange={(e) => set(key, e.target.value)} />
//     </label>
//   );

//   return (
//     <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/40 p-4">
//       <form className="my-4 w-full max-w-4xl rounded bg-white p-4 shadow-xl" onSubmit={onSave}>
//         <div className="mb-3 flex items-center justify-between border-b border-line pb-2">
//           <h2 className="text-[15px] font-semibold">Add Customer</h2>
//           <button type="button" aria-label="Close" onClick={onClose}><Icon name="x" size={18} /></button>
//         </div>

//         {error && (
//           <div className="flash flash-err mb-3 space-y-2">
//             <div className="flex flex-wrap items-center justify-between gap-2">
//               <span>{error}</span>
//               {existingMatches.length === 1 && onUseExisting && (
//                 <button
//                   type="button"
//                   className="btn btn-primary h-7 px-2.5 text-[12px]"
//                   onClick={() => onUseExisting(existingMatches[0])}
//                 >
//                   Use Existing ({customerLabel(existingMatches[0])})
//                 </button>
//               )}
//             </div>
//             {existingMatches.length > 1 && onUseExisting && (
//               <div className="max-h-40 overflow-y-auto rounded border border-red-200 bg-white p-2 text-[12px] text-ink">
//                 {existingMatches.map((m) => (
//                   <div key={m._id} className="flex items-center justify-between gap-2 border-b border-line py-1 last:border-b-0">
//                     <span className="truncate">
//                       <b>{customerLabel(m)}</b>
//                       {(m.sourceBusinessName || m.sourceLocationName) && (
//                         <span className="ml-1.5 text-inkmuted">
//                           ({[m.sourceBusinessName, m.sourceLocationName].filter(Boolean).join(' / ')})
//                         </span>
//                       )}
//                     </span>
//                     <button
//                       type="button"
//                       className="btn btn-primary h-6 shrink-0 px-2 text-[11px]"
//                       onClick={() => onUseExisting(m)}
//                     >
//                       Select
//                     </button>
//                   </div>
//                 ))}
//               </div>
//             )}
//           </div>
//         )}

//         {/* SAME PANEL AS THE SUPPLIER FORM, not a copy of it - one GST parser
//             and one Excel reader, so a fix to either reaches both screens.

//             Every control inside it is type="button", which matters here in a
//             way it does not on the supplier page: this dialog IS a form, and a
//             bare button would submit the customer instead of opening the
//             importer. Its own modals sit at z-[80], above this dialog's
//             z-[60], so the paste box is not trapped behind it. */}
//         <SupplierImportPanel
//           subject="Customer"
//           data={values}
//           labels={IMPORT_LABELS}
//           onApply={(patch) => setValues((current) => ({
//             ...current,
//             ...translateImport(patch, CUSTOMER_DEFAULTS),
//           }))}
//         />

//         <div className="grid grid-cols-1 gap-x-4 gap-y-2 md:grid-cols-4">
//           <label className="f-label">Type *<select className="f-input" value={values.typeId} onChange={(e) => set('typeId', e.target.value)} required disabled={typeLocked}>
//             <option value="">Select...</option>{typeOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
//           </select></label>
//           <label className="f-label">Business Type *<select className="f-input" value={values.businessType} onChange={(e) => set('businessType', e.target.value)} required>
//             <option>Registered</option><option>Un-Registered</option>
//           </select></label>
//           {/* GST NO and BUSINESS NAME belong to a REGISTERED customer, so they
//               are shown only when Business Type says so. An un-registered
//               walk-in has neither, and two boxes that can never be filled are
//               two boxes in the way of a sale.

//               Their values are NOT cleared here. Switching the dropdown is one
//               click and easily a mis-click, and wiping an imported GSTIN and
//               business name on the way past would mean pasting the portal
//               result again; flipping back to Registered brings them straight
//               back. What must not happen is SAVING them against a customer
//               marked un-registered, and that is handled once at the point of
//               save - see saveCustomer. */}
//           {values.businessType === 'Registered' && text('gstNo', 'GST NO (ex: 22AAAAA0000A1Z5)')}
//           {values.businessType === 'Registered' && text('businessName', 'Business Name *', true)}
//           {/* Short Name is hidden, not removed - it stays in CUSTOMER_DEFAULTS
//               and is still submitted, and the full Customer master screen still
//               shows it. Same call as State / Country / District / Taluk / Fax
//               below: the counter does not type it. */}
//           {/* PREFIX and GENDER describe a PERSON. A registered customer is a
//               business, so both are put away when Business Type says so - and
//               dropped from what is saved, see saveCustomer. */}
//           {values.businessType !== 'Registered' && <label className="f-label">Prefix<select className="f-input" value={values.prefix} onChange={(e) => {
//             const next = e.target.value;
//             /* one setValues, not set() twice: two calls in the same handler
//                would each start from the same snapshot and the second would
//                drop the first. */
//             setValues((current) => ({
//               ...current,
//               prefix: next,
//               gender: GENDER_FOR_PREFIX[next] || current.gender,
//             }));
//           }}>
//             {/* <option>Mr.</option><option>Mrs.</option><option>Ms.</option><option>Dr.</option> */}
          
//             <option>Mr.</option>
//     <option>Mrs.</option>
//     <option>Ms.</option>
//     <option>Dr.</option>
//     <option>Prof.</option>
//     <option>CA</option>
//     <option>Sr.</option>
//     <option>Fr.</option>
//     <option>M/s.</option>
//           </select></label>}
//           {/* ONE NAME BOX, not three. The counter is told a name - "Sagar
//               Kumar" - and is not in a position to decide which part of it is a
//               middle name; three boxes made that guess the operator's problem
//               and slowed down a dialog that opens mid-sale.

//               Everything typed goes into firstName, and middleName / lastName
//               stay blank. Nothing downstream has to change for that: every
//               place that shows a customer's name joins the three parts with a
//               space and drops the empty ones - customerLabel above, the same
//               composition in the Customer master and on the invoice - so a
//               whole name in the first part reads back exactly as typed.

//               They are still declared in CUSTOMER_DEFAULTS and still submitted,
//               blank, because the Customer master screen keeps all three boxes
//               and a record saved here has to open there without gaps. */}
//           {/* NAME is who an UN-REGISTERED walk-in is. A registered customer is
//               identified by its business - LABH FASHIONS, not the person at the
//               counter - so the box is put away and Business Name above carries
//               the required star instead. Exactly one identity field is asked
//               for in either state, never none and never both. */}
//           {values.businessType !== 'Registered' && text('firstName', 'Name *', true)}
//           <label className="f-label">{/* a business was incorporated, not born - same field */}{values.businessType === 'Registered' ? 'Date of Incorporation' : 'DOB'}<input className="f-input" type="date" value={values.dob || ''} onChange={(e) => set('dob', e.target.value)} /></label>
//           {values.businessType !== 'Registered' && <label className="f-label">Gender<select className="f-input" value={values.gender || ''} onChange={(e) => set('gender', e.target.value)}>
//             <option value="">--Select Gender--</option><option>Male</option><option>Female</option><option>Other</option>
//           </select></label>}
//         </div>

//         <div className="form-section-title mt-4 border-t border-line pt-3">Billing Details</div>
//         <div className="grid grid-cols-1 gap-x-4 gap-y-2 md:grid-cols-4">
//           {/* City and Zip keep their own field types: City is the searchable
//               picker, and Zip auto-fills city / state / country / district /
//               taluk, which is why it is not just another text box. */}
//           <div><Field f={{ k: 'billingCity', label: 'City', type: 'city' }} value={values.billingCity} onChange={set} /></div>
//           <div><Field f={{ k: 'billingZipCode', label: 'Pin Code', type: 'zip', fill: { city: 'billingCity', state: 'billingState', country: 'billingCountry', district: 'billingDistrict', taluk: 'billingTaluk' } }} value={values.billingZipCode} onChange={set} /></div>
//           {text('billingMobile', 'Mobile *', true)}
//           {BILLING_ROWS.map(([key, label]) => text(key, label))}
//         </div>

//         {/* Same free-text notes field as the full Customer form, where it sits
//             below Shipping Details. This dialog has no shipping block, so it
//             goes at the end. */}
//         <div className="form-section-title mt-4 border-t border-line pt-3">Additional Details</div>
//         <label className="f-label block">
//           <textarea className="f-input f-textarea" value={values.additionalDetails || ''}
//             placeholder="Any additional details about this customer"
//             onChange={(e) => set('additionalDetails', e.target.value)} />
//         </label>

//         <div className="mt-4 flex justify-end gap-2">
//           <button type="button" className="btn" onClick={onClose}>Cancel</button>
//           <button className="btn btn-primary" disabled={saving}><Icon name="save" size={14} /> {saving ? 'Saving...' : 'Add Customer'}</button>
//         </div>
//       </form>
//     </div>
//   );
// }

// export default function PosTill() {
//   const router = useRouter();
//   const sp = useSearchParams();
//   const { can, permsReady, isCompanyLocked, isLocationLocked, user, userReady } = useScope();
//   /* Cashier accounts bill walk-in POS customers only: the Add Customer Type
//      box is locked on the POS CUSTOMER contact type, and POST /api/customer
//      refuses anything else from this role. */
//   const isCashier = user?.role === 'Cashier';
//   /* Cashiers always bill on today's date: lock the date picker in the UI and
//      pin/enforce today's date server-side in POST/PUT /api/sell-pos. */
//   const dateLocked = isCashier;
//   const todayYmd = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
//   /* Cashiers bill at list price: the discount boxes stay VISIBLE but locked.
//      POST/PUT /api/sell-pos reject discount values from this role server-side
//      too, so the lock is presentation, not the enforcement. */
//   const discountLocked = isCashier;
//   /* Admin and above get BOTH discount boxes - Disc % and Disc Amt are two
//      ways of saying one thing and calculate each other (decimals to 2dp).
//      Cashiers get neither the columns nor the line-wise boxes; POST/PUT
//      reject discount values for the role server-side regardless. */
//   const canDiscount = !discountLocked;
//   const canReadSalesPerson = permsReady && can('/admin/staff-management/staff/salesperson', 'read');
//   /* Cashiers bill walk-in customers, so the customer picker and the Add
//      Customer dialog are part of the till for them even when the role has no
//      Customer-master permission - POST /api/customer still pins their type
//      to POS CUSTOMER server-side. */
//   const canReadCustomer = permsReady && (
//     isCashier
//     || can('/admin/contact/customer', 'read')
//     || can('/admin/transaction/sell/pos', 'read')
//     || can('/admin/transaction/sell/pos', 'create')
//   );
//   const canCreateCustomer = canReadCustomer && can('/admin/contact/customer', 'create');
//   const canReadMasterStockReport = permsReady && can('/admin/report/master-stock-report', 'read');
//   const canAdjustStock = permsReady && can('/admin/transaction/sell/pos', 'adjustStock');
//   const canPosReturn = permsReady && can('/admin/transaction/sell/pos-return', 'create');
//   const initialBusiness = sp.get('business') || '';
//   const initialLocation = sp.get('location') || '';
//   const finYear = sp.get('finYear') || '2026-2027';
//   const exchangeReturnParam = sp.get('exchangeReturn') || '';
//   /* ?invoice=<id> opens the till in EDIT mode for an existing POS bill -
//      the list page's Edit action links here. Loaded once below; saving goes
//      to PUT /api/sell-pos/<id> instead of creating a new invoice. */
//   const editId = sp.get('invoice') || '';
//   const [business, setBusiness] = useState(initialBusiness);
//   const [businesses, setBusinesses] = useState([]);
//   const [now, setNow] = useState(null);
//   const [saleDate, setSaleDate] = useState('');
//   const [locations, setLocations] = useState([]);
//   const [location, setLocation] = useState(initialLocation);
//   const [counters, setCounters] = useState([]);
//   const [counter, setCounter] = useState('');
//   /* Staff Management -> Sales Persons, via /api/options?ref=salesperson.
//      Fetched ONLY when the role holds Sales Person read permission. */
//   const { options: salesPeople } = useOptions(
//     'salesperson',
//     '',
//     canReadSalesPerson && Boolean(business),
//     { business, location },
//   );

//   const [salesPerson, setSalesPerson] = useState('');
//   const [payMode, setPayMode] = useState('Cash');
//   const [customerOptions, setCustomerOptions] = useState([{ value: 'walkin', label: 'Walk-in Customer' }]);
//   const [customer, setCustomer] = useState('walkin');
//   const [selectedCustomer, setSelectedCustomer] = useState(null);
//   const [customerSearch, setCustomerSearch] = useState('');
//   const [customerTypes, setCustomerTypes] = useState([]);
//   /* The POS CUSTOMER contact type, matched on its label the same way the
//      backend matches the stored name. Exact "POS CUSTOMER" wins over any
//      other type that merely starts with POS. */
//   const posCustomerType = useMemo(() => {
//     const exact = customerTypes.find((o) => /^\s*pos\s*customer\s*$/i.test(String(o.label || '')));
//     return exact || customerTypes.find((o) => /^\s*pos\b/i.test(String(o.label || ''))) || null;
//   }, [customerTypes]);
//   const posTypeId = posCustomerType?.value || '';
//   const [showCustomerForm, setShowCustomerForm] = useState(false);
//   const [customerForm, setCustomerForm] = useState(CUSTOMER_DEFAULTS);
//   const [savingCustomer, setSavingCustomer] = useState(false);
//   const [customerFormError, setCustomerFormError] = useState('');
//   const [existingCustomerMatches, setExistingCustomerMatches] = useState([]);
//   const [items, setItems] = useState([]);
//   /* The highlighted bill line, by index. Arrow Up / Down moves THAT line up
//      or down the bill - see the keyboard effect further down. Set by clicking
//      a row, and to the newest line (index 0) whenever one is added. */
//   const [activeRow, setActiveRow] = useState(null);
//   const [itemSuggestions, setItemSuggestions] = useState([]);

//   /* Line Wise Discount - the two footer boxes. Each applies ACROSS every line
//      on the bill rather than storing a bill-level figure, which is what the
//      "line wise" wording means: typing 10 here is the same as typing 10 into
//      the Disc % column of every row.

//      They are two ways of saying one thing, so setting either clears the other
//      - leaving both filled would leave the operator no way to tell which one
//      the lines actually took. */
//   /* Shipping is entered either inside Multiple Pay or via the "Add Shipping Charge"
//      dialog; held as structured GST-aware breakdown plus a dialog draft so closing
//      the dialog cancels rather than half-applies. */
//   const emptyShipment = () => ({ ...DEFAULT_SHIPMENT_DETAILS, amountInput: '', legacyAmount: 0 });
//   const [shippingDetails, setShippingDetails] = useState(emptyShipment);
//   const [shippingDraft, setShippingDraft] = useState(emptyShipment);
//   const [shippingDialogError, setShippingDialogError] = useState('');
//   const [showShipping, setShowShipping] = useState(false);

//   const selectedBusinessDoc = businesses.find((b) => b.value === business) || null;
//   const selectedLocationDoc = locations.find((l) => l.value === location) || null;
//   const activeCustomerDoc = customer !== 'walkin'
//     ? (selectedCustomer || customerOptions.find((o) => o.value === customer)?.customer || null)
//     : null;
//   const isInterstate = isInterstatePosSupply({
//     sellerState: selectedLocationDoc?.state || selectedBusinessDoc?.state || '',
//     sellerGstin: selectedLocationDoc?.gstin || selectedBusinessDoc?.gstin || '',
//     customerState: activeCustomerDoc?.billingState || '',
//     customerGstin: activeCustomerDoc?.gstNo || '',
//   });
//   const computedShipping = computeShipmentTotals(
//     {
//       ...shippingDetails,
//       amount: shippingDetails.amountInput !== undefined && shippingDetails.amountInput !== ''
//         ? Number(shippingDetails.amountInput)
//         : shippingDetails.amount,
//     },
//     { isInterstate },
//   );
//   const shipping = computedShipping.enabled
//     ? computedShipping.totalAmount
//     : round2(Number(shippingDetails.legacyAmount || 0));
//   const [lineDiscPct, setLineDiscPct] = useState('');
//   const [lineDiscAmt, setLineDiscAmt] = useState('');

//   function applyLineDiscountPct(value) {
//     setLineDiscPct(value);
//     setLineDiscAmt('');
//     const pct = Math.max(0, Math.min(100, Number(value || 0) || 0));
//     /* pct mode: the percentage is the line's truth - any typed amount drops */
//     setItems((rows) => rows.map((row) => ({ ...row, discountPct: pct, discountAmt: '' })));
//   }

//   /* An absolute amount is stored as the percentage that produces it, because
//      every total on this screen is derived from discountPct (see `rows`). A
//      line with no value to discount takes 0 rather than dividing by zero. */
//   /* amount mode: the rupee figure is the line's truth (discountAmt) and the
//      percentage is only its display equivalent - the same two fields the
//      per-row boxes write, so every total derives identically. */
//   function applyLineDiscountAmt(value) {
//     setLineDiscAmt(value);
//     setLineDiscPct('');
//     const amount = Math.max(0, Number(value || 0) || 0);
//     setItems((rows) => rows.map((row) => {
//       const gross = Number(row.rsp || 0) * Number(row.qty || 0);
//       return {
//         ...row,
//         discountAmt: value === '' ? '' : String(amount),
//         discountPct: gross > 0 ? Math.min(100, (amount / gross) * 100) : 0,
//       };
//     }));
//   }
//   const [selectedProduct, setSelectedProduct] = useState(null);
//   const [previewImage, setPreviewImage] = useState(null);
//   const [showMultiplePay, setShowMultiplePay] = useState(false);
//   const [code, setCode] = useState('');
//   const [msg, setMsg] = useState('');
//   const [cashier, setCashier] = useState('');


//   /* Held bills. Parked server-side (models/PosHold.js) rather than in
//      localStorage so a hold survives a refresh or a crashed browser and can be
//      picked up at another till on the same counter. */
//   /* Exchange mode. Ticking it reveals the Invoice No box.

//      ONLY THE FIRST line added afterwards is the return - that is the piece the
//      customer is handing back against the invoice, so it is flagged isReturn,
//      prints red and counts against the bill. Everything scanned after it is the
//      replacement and behaves like a normal sale, so the net is
//      "new goods minus returned goods" - the difference the customer actually
//      pays. */
//   const [showCalc, setShowCalc] = useState(false);
//   const [isExchange, setIsExchange] = useState(false);
//   /* 'return' = scanning returned garment(s) against the parent invoice;
//      'sale'   = scanning new replacement items after at least one return row */
//   const [exchangeScanMode, setExchangeScanMode] = useState('return');
//   /* The sale being exchanged against is CHOSEN, not typed: the operator scans
//      the piece and picks which of its past sales it came from. */
//   const [exchangePick, setExchangePick] = useState(null);   // { code, rows }
//   const [exchangeBusy, setExchangeBusy] = useState(false);
//   const scanRef = useRef(null);
//   /* THE CASHIER'S OWN COUNTER (22-10-2026): set on Roles & Permissions ->
//      Add User. When it is one of this location's counters it is picked for
//      them and the dropdown is LOCKED on it - the cashier cannot change it
//      (user, 22-10-2026). No assignment, or a location where their counter
//      does not exist = the dropdown works as before. */
//   const [assignedCounter, setAssignedCounter] = useState('');
//   const counterChoices = counters;
//   const counterLocked = Boolean(assignedCounter) && counters.some((c) => c.value === assignedCounter);
//   useEffect(() => {
//     if (counterLocked && counter !== assignedCounter) setCounter(assignedCounter);
//   }, [counterLocked, assignedCounter, counter]);
//   /* a bill save in flight - see submitPayment (user, 22-10-2026) */
//   const submittingRef = useRef(false);
//   const [submitting, setSubmitting] = useState(false);
//   /* 'qty' | 'scan' | null - where the cursor should go once the row just
//      added has been rendered. Cleared as soon as it has been honoured. */
//   const [focusAfterAdd, setFocusAfterAdd] = useState(null);
//   const [editMeta, setEditMeta] = useState(null);
//   const [showReturnModal, setShowReturnModal] = useState(false);
//   const [returnModalExchangeHint, setReturnModalExchangeHint] = useState(false);
//   const [exchangeInvoiceId, setExchangeInvoiceId] = useState('');
//   const [exchangeParentNo, setExchangeParentNo] = useState('');
//   const [exchangeReturnId, setExchangeReturnId] = useState('');
//   const [exchangeReturnNo, setExchangeReturnNo] = useState('');
//   const [exchangeReason, setExchangeReason] = useState('Exchange');
//   const [holds, setHolds] = useState([]);
//   const [showHolds, setShowHolds] = useState(false);
//   const [holding, setHolding] = useState(false);

//   /* Scanner plumbing. intent SELL makes the server apply the till's rules -
//      in stock, at THIS location, not already sold. */
//   const beep = useScanSound();
//   /* Runs after the new row is on screen - see setFocusAfterAdd above. Rows are
//      newest-first, so the one just added is index 0. */
//   useEffect(() => {
//     if (!focusAfterAdd) return;
//     if (focusAfterAdd === 'qty') document.querySelector('[data-qty-row="0"]')?.focus();
//     else scanRef.current?.focus();
//     setFocusAfterAdd(null);
//   }, [focusAfterAdd, items]);

//   /* Ticking Exchange puts the cursor in the scan box - the next thing the
//      operator does is scan what is coming back. */
//   useEffect(() => { if (isExchange) scanRef.current?.focus(); }, [isExchange]);

//   /* A returned piece is SOLD, not in stock, so it cannot be scanned with the
//      till's SELL rules - that is what produced "already sold". The return leg
//      uses POS_RETURN, which requires the unit to be sold AND to have been sold
//      on this very invoice. */
//   const { lookup: lookupReturn } = useBarcodeLookup({
//     business, location, intent: 'POS_RETURN', invoiceId: exchangeInvoiceId,
//   });

//   const { lookup: lookupBarcode, busy: scanBusy } = useBarcodeLookup({
//     business, location, intent: 'SELL',
//   });

//   useEffect(() => {
//     const syncClock = () => {
//       const current = new Date();
//       setNow(current);
//       if (isCashier && !editId) setSaleDate(todayYmd());
//     };
//     setNow(new Date());
//     if (!editId) setSaleDate(todayYmd());
//     const timer = setInterval(syncClock, 30000);
//     return () => clearInterval(timer);
//   }, [isCashier, editId]);

//   /* Things that do not depend on the chosen business. */
//   useEffect(() => {
//     const json = (url) => fetch(url).then((r) => r.json());
//     json('/api/auth/me').then((d) => {
//       setCashier(d?.user ? `${d.user.name} (Cashier)` : '');
//       setAssignedCounter(d?.user?.counterId || '');
//     }).catch(() => {});
//     json('/api/options?ref=business').then((d) => {
//       const options = d?.options || [];
//       setBusinesses(options);
//       if (!business) setBusiness(options.find((option) => option.isDefault)?.value || options[0]?.value || '');
//     }).catch(() => {});
//   }, []);

//   /* Everything scoped to the chosen business.

//      Held until `business` is actually set. It used to fire on the first render
//      too, when business is still '' - and /api/options applies no business
//      filter for an empty value, so that call came back with EVERY location in
//      the database. Whichever of the two responses landed last won, which is why
//      the picker showed all locations until the page was reloaded.

//      `off` discards a response whose business is no longer the selected one, so
//      a slow reply for the previous branch cannot overwrite the current list. */
//   useEffect(() => {
//     if (!business) { setLocations([]); setCustomerTypes([]); return undefined; }

//     let off = false;
//     const json = (url) => fetch(url, { cache: 'no-store' }).then((r) => r.json());

//     json(`/api/options?ref=companylocations&business=${business}`).then((d) => {
//       if (off) return;
//       const options = d?.options || [];
//       setLocations(options);
//       if (!location && options[0]) setLocation(options[0].value);
//     }).catch(() => {});

//     if (canReadCustomer) {
//       json(`/api/options?ref=contact-type-customer&business=${business}`)
//         .then((d) => { if (!off) setCustomerTypes(d?.options || []); })
//         .catch(() => {});
//     } else {
//       setCustomerTypes([]);
//     }

//     return () => { off = true; };
//   }, [business, canReadCustomer]);

//   /* EDIT MODE - load the stored bill into the till once. Stored items keep
//      the till's own row fields (the POST spread them through), so they map
//      straight back; barcodeNo/itemName/rate are the server's canonical
//      spellings and are aliased onto the names the grid reads. */
//   const editLoadedRef = useRef(false);
//   const reloadEditMeta = useCallback(async (id) => {
//     if (!id) return;
//     try {
//       const r = await fetch(`/api/sell-pos/${id}`, { cache: 'no-store' });
//       const d = await r.json();
//       if (!d?.doc) return;
//       const doc = d.doc;
//       setEditMeta({
//         invoiceNo: doc.invoiceNo || '',
//         payments: Array.isArray(doc.payments) ? doc.payments : [],
//         sellNote: doc.sellNote || '',
//         staffNote: doc.staffNote || '',
//         salesChannel: doc.salesChannel || '',
//         returns: Array.isArray(doc.returns) ? doc.returns : [],
//       });
//     } catch { /* ignore reload failure */ }
//   }, []);

//   useEffect(() => {
//     if (!editId || editLoadedRef.current) return;
//     editLoadedRef.current = true;
//     let off = false;
//     fetch(`/api/sell-pos/${editId}`, { cache: 'no-store' })
//       .then((r) => r.json())
//       .then((d) => {
//         if (off || !d?.doc) return;
//         const doc = d.doc;
//         setEditMeta({
//           invoiceNo: doc.invoiceNo || '',
//           payments: Array.isArray(doc.payments) ? doc.payments : [],
//           sellNote: doc.sellNote || '',
//           staffNote: doc.staffNote || '',
//           salesChannel: doc.salesChannel || '',
//           returns: Array.isArray(doc.returns) ? doc.returns : [],
//         });
//         setBusiness(String(doc.businessId || business));
//         setLocation(String(doc.locationId || location));
//         setSaleDate(doc.date ? String(doc.date).slice(0, 10) : saleDate);
//         setCounter(doc.counterId ? String(doc.counterId) : '');
//         setPayMode(doc.billingType || 'Cash');
//         if (doc.shippingDetails && doc.shippingDetails.enabled) {
//           setShippingDetails({
//             ...DEFAULT_SHIPMENT_DETAILS,
//             ...doc.shippingDetails,
//             amountInput: doc.shippingDetails.amount ? String(doc.shippingDetails.amount) : '',
//             legacyAmount: 0,
//           });
//         } else {
//           setShippingDetails({ ...emptyShipment(), legacyAmount: Number(doc.shipping || 0) });
//         }
//         if (doc.customerId && doc.customerSnapshot) {
//           const cid = String(doc.customerId);
//           setCustomerOptions((opts) => [
//             { value: cid, label: customerLabel(doc.customerSnapshot), customer: doc.customerSnapshot },
//             ...opts.filter((o) => o.value !== cid && o.value !== 'walkin'),
//           ]);
//         }
//         setCustomer(doc.customerId ? String(doc.customerId) : 'walkin');
//         setSelectedCustomer(doc.customerSnapshot || null);
//         setCustomerSearch('');
//         const spId = String((doc.items || []).find((l) => l.salesPerson)?.salesPerson || '');
//         if (spId) setSalesPerson(spId);
//         setItems((doc.items || []).map((l) => ({
//           ...l,
//           barcode: l.barcode || l.barcodeNo || '',
//           name: l.name || l.itemName || '',
//           rsp: l.rsp ?? l.rate ?? '',
//         })));
//       })
//       .catch(() => {});
//     return () => { off = true; };
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [editId]);

//   /* Load an existing PosReturn credit note onto a fresh exchange bill when
//      opened via /admin/pos/add?exchangeReturn=<posReturnId>. */
//   const exchangeReturnLoadedRef = useRef('');
//   useEffect(() => {
//     if (editId || !exchangeReturnParam || exchangeReturnLoadedRef.current === exchangeReturnParam) return;
//     exchangeReturnLoadedRef.current = exchangeReturnParam;
//     let off = false;
//     fetch(`/api/sell-pos-return/${exchangeReturnParam}`, { cache: 'no-store' })
//       .then((r) => r.json())
//       .then((d) => {
//         if (off || !d?.doc) return;
//         const ret = d.doc;
//         if (ret.exchangeInvoiceId) {
//           setMsg(`Credit note ${ret.invoiceNo || ''} was already used on exchange invoice ${ret.exchangeInvoiceNo || ''}.`);
//           return;
//         }
//         if (ret.businessId) setBusiness(String(ret.businessId));
//         if (ret.locationId) setLocation(String(ret.locationId));
//         if (ret.customerId) setCustomer(String(ret.customerId));
//         setIsExchange(true);
//         setExchangeReturnId(String(ret._id));
//         setExchangeReturnNo(ret.invoiceNo || '');
//         setExchangeInvoiceId(ret.parentInvoiceId ? String(ret.parentInvoiceId) : '');
//         setExchangeParentNo(ret.parentInvoice || '');
//         setExchangeReason(ret.reason || 'Exchange');
//         setItems((ret.items || []).map((l) => ({
//           itemId: l.originalItemId || l.barcodeNo,
//           barcodeNo: l.barcodeNo || '',
//           barcode: l.barcodeNo || '',
//           code: l.itemCode || l.code || '',
//           itemCode: l.itemCode || l.code || '',
//           name: l.itemName || l.description || l.itemCode || '',
//           itemName: l.itemName || '',
//           description: l.description || l.itemName || '',
//           hsn: l.hsn || '',
//           gst: Number(l.gst || 0),
//           uom: l.uom || '',
//           uomType: l.uomType || '',
//           qty: Number(l.qty || 1),
//           closing: Number(l.qty || 1),
//           rsp: Number(l.rsp ?? l.rate ?? 0),
//           rate: Number(l.rate ?? l.rsp ?? 0),
//           discountPct: Number(l.discountPct || 0),
//           discountAmt: l.discountAmt || '',
//           salesPerson: l.salesPerson ? String(l.salesPerson) : '',
//           image: l.image || '',
//           isReturn: true,
//           creditLocked: true,
//         })));
//         setMsg(`Exchange credit note ${ret.invoiceNo || ''} loaded. Scan new replacement items to complete exchange.`);
//       })
//       .catch(() => {});
//     return () => { off = true; };
//   }, [editId, exchangeReturnParam]);

//   function changeBusiness(value) {
//     setBusiness(value);
//     setLocation('');
//     /* the sales person picked belongs to the previous business */
//     setSalesPerson('');
//     setCustomer('walkin');
//     setSelectedCustomer(null);
//     setCustomerSearch('');
//     setCustomerOptions([{ value: 'walkin', label: 'Walk-in Customer' }]);
//     setRedeemPoints(0);
//     setLoyalty(null);
//   }

//   useEffect(() => {
//     fetch(`/api/pos-counter?perPage=200&business=${business}&location=${location}`).then((r) => r.json()).then((d) => setCounters((d.rows || [])
//       /* the master offers Active / Inactive; retiring a counter should take
//          it off the till, not just out of the master list */
//       .filter((r) => String(r.status || 'Active').toLowerCase() !== 'inactive')
//       .map((r) => ({ value: String(r._id), label: r.counterName })))).catch(() => {});
//   }, [business, location]);

//   useEffect(() => {
//     if (!permsReady) return;
//     if (!canReadCustomer) {
//       setCustomer('walkin');
//       setSelectedCustomer(null);
//       setCustomerSearch('');
//       setCustomerTypes([]);
//       setShowCustomerForm(false);
//       setCustomerOptions([{ value: 'walkin', label: 'Walk-in Customer' }]);
//     }
//     if (!canReadSalesPerson) {
//       setSalesPerson('');
//       setItems((rows) => (rows.some((r) => r.salesPerson) ? rows.map((r) => (r.salesPerson ? { ...r, salesPerson: '' } : r)) : rows));
//     }
//   }, [permsReady, canReadCustomer, canReadSalesPerson]);

//   useEffect(() => {
//     if (!canReadCustomer) {
//       setCustomerOptions([{ value: 'walkin', label: 'Walk-in Customer' }]);
//       return undefined;
//     }
//     const selectedOption = customer && customer !== 'walkin' && selectedCustomer
//       ? { value: customer, label: customerLabel(selectedCustomer), customer: selectedCustomer }
//       : null;
//     const baseOptions = selectedOption
//       ? [selectedOption, { value: 'walkin', label: 'Walk-in Customer' }]
//       : [{ value: 'walkin', label: 'Walk-in Customer' }];

//     if (!business) {
//       setCustomerOptions(baseOptions);
//       return undefined;
//     }

//     const query = customerSearch.trim();
//     /* Avoid full-scan queries on a single typed character; fetch recent 20 when
//        empty and server-search once 2+ characters are entered. */
//     if (query.length === 1) {
//       return undefined;
//     }

//     let off = false;
//     const runFetch = () => {
//       const qs = new URLSearchParams({
//         pos: '1',
//         perPage: query ? '30' : '20',
//         business,
//         location: location || '',
//         search: query,
//       });
//       fetch(`/api/customer?${qs}`, { cache: 'no-store' })
//         .then((r) => r.json())
//         .then((d) => {
//           if (off) return;
//           const rows = Array.isArray(d.rows) ? d.rows : [];
//           if (rows.length) {
//             const byValue = new Map();
//             if (selectedOption) byValue.set(selectedOption.value, selectedOption);
//             rows.forEach((r) => {
//               const id = String(r._id);
//               byValue.set(id, { value: id, label: customerLabel(r), customer: r });
//             });
//             if (!byValue.has('walkin')) {
//               byValue.set('walkin', { value: 'walkin', label: 'Walk-in Customer' });
//             }
//             setCustomerOptions(Array.from(byValue.values()));
//           } else {
//             const emptyList = [];
//             if (selectedOption) emptyList.push(selectedOption);
//             if (query && canCreateCustomer) {
//               emptyList.push({ value: 'add-customer', label: 'Add Customer', addCustomer: true });
//             }
//             emptyList.push({ value: 'walkin', label: 'Walk-in Customer' });
//             setCustomerOptions(emptyList);
//           }
//         })
//         .catch(() => {});
//     };

//     if (!query) {
//       runFetch();
//       return () => { off = true; };
//     }

//     const timer = setTimeout(runFetch, 220);
//     return () => { off = true; clearTimeout(timer); };
//   }, [business, location, customerSearch, customer, selectedCustomer, canReadCustomer, canCreateCustomer]);

//   /* Item suggestions for the scan box.

//      THE CLEANUP HAS TO CANCEL THE ANSWER, NOT JUST THE TIMER. Clearing the
//      timeout alone left a request that had already gone out still running, and
//      its `.then` fired after the box had been emptied - so scanning an item
//      added the line, cleared the box, and then the dropdown reopened over an
//      empty search with the previous query's results still in it. `off` is
//      checked before every setState, which is the same guard the business /
//      location effect above uses. */
//   useEffect(() => {
//     const query = code.trim();
//     if (!query || !business || !location) { setItemSuggestions([]); return undefined; }

//     let off = false;
//     const timer = setTimeout(() => {
//       fetch(`/api/inventory-barcode-list?perPage=10&groupBy=barcode&business=${business}&location=${location}&search=${encodeURIComponent(query)}`)
//         .then((r) => r.json())
//         .then((d) => { if (!off) setItemSuggestions(d.rows || []); })
//         .catch(() => { if (!off) setItemSuggestions([]); });
//     }, 250);

//     return () => { off = true; clearTimeout(timer); };
//   }, [business, location, code]);

//   function updateItem(index, key, value) {
//     setItems((rows) => rows.map((row, i) => {
//       if (i !== index) return row;
//       if (row.creditLocked && (key === 'qty' || key === 'rsp' || key === 'discountPct' || key === 'discountAmt')) return row;
//       /* exchange return (red) line: RSP and Disc % stay locked to original bill;
//          qty stays locked on 1-pc items, or capped at sold/returnable qty when > 1 */
//       if (row.isReturn && (key === 'rsp' || key === 'discountPct' || key === 'discountAmt')) return row;
//       if (row.isReturn && key === 'qty') {
//         const cfg = posQtyConfig(row);
//         const cap = Number(row.closing || 0);
//         if (!cfg.allowDecimal && cap <= 1) return row;
//         if (cap > 0 && Number(value) > cap) return { ...row, qty: cap };
//       }
//       return { ...row, [key]: value };
//     }));
//   }

//   /* STOCK ISSUE and STOCK ADDITION are opposite directions of the same
//      adjustment, so a line can be one or the other but never both.

//      Ticking one CLEARS the other rather than refusing the click: an operator
//      who ticks Addition on a line already marked Issue is correcting the
//      direction, not making a mistake to be told about, and a checkbox that
//      silently does nothing is worse than one that moves.

//      Both unticked stays valid, and is the ordinary case - a line that is
//      simply being sold adjusts no stock in either direction.

//      Enforced here rather than at the server, which files ONE ADJUSTMENT PER
//      FLAG (see registerEntry in app/api/sell-pos/route.js). A line carrying
//      both produced a Subtraction and an Addition of the same quantity: they
//      cancel out, so the stock is right, but the Stock Adjustment screen is
//      left holding two documents that together describe nothing. The server
//      still reads the two flags independently, so a bill saved before this
//      change is unaffected.

//      Only FABRICS and PLAIN FABRICS lines may take a Stock - / + (user,
//      30-10-2026); the boxes are disabled on every other line. AND the user
//      must have the adjustStock permission for POS. */
//   /* STOCK − / + QUANTITY BUTTONS (user, 07-12-2026): each press moves the
//      line quantity by 0.25. When a CASHIER presses them, Admin / Super Admin
//      get an alert in the top-bar bell. Presses on one line are batched - one
//      alert ~2.5s after the last press, carrying the quantity before and after -
//      so five quick presses make one notification, not five. The server records
//      only for the Cashier role (read from the session), so this check is just
//      to save a request. */
//   const stockPressRef = useRef({});
//   function reportStockPress(row, qtyBefore, qtyAfter) {
//     if (!isCashier || !business) return;
//     const key = String(row.barcodeNo || row.barcode || row.itemId || '');
//     const pending = stockPressRef.current[key] || { qtyBefore: Number(qtyBefore) || 0, presses: 0 };
//     clearTimeout(pending.timer);
//     pending.presses += 1;
//     pending.qtyAfter = Number(qtyAfter) || 0;
//     pending.timer = setTimeout(() => {
//       delete stockPressRef.current[key];
//       const change = roundStepQty(pending.qtyAfter - pending.qtyBefore, 2);
//       if (!change) return;
//       fetch('/api/notifications/pos-stock', {
//         method: 'POST',
//         headers: { 'Content-Type': 'application/json' },
//         body: JSON.stringify({
//           business, location, finYear,
//           barcode: row.barcodeNo || row.barcode || '',
//           itemCode: row.itemCode || '',
//           description: row.description || row.printDescription || row.name || '',
//           unit: posQtyConfig(row).unit,
//           qtyBefore: pending.qtyBefore, qtyAfter: pending.qtyAfter, change, presses: pending.presses,
//         }),
//       }).catch(() => { /* an alert that fails to send must never block billing */ });
//     }, 2500);
//     stockPressRef.current[key] = pending;
//   }

//   /* the exchange return (red) line is locked - no Stock - / + on it (user, 08-12-2026) */
//   /* (user, 08-12-2026) the Fabrics / Plain Fabrics-only limit is lifted -
//      every sale line may take a Stock - / +; only the exchange return line
//      and users without the adjustStock permission are locked out. */
//   const stockAdjustable = (row) => canAdjustStock && !row?.isReturn;
//   function setStockFlag(index, key, checked) {
//     const other = key === 'stockIssue' ? 'stockAddition' : 'stockIssue';
//     setItems((rows) => rows.map((row, i) => (
//       i === index && stockAdjustable(row)
//         ? { ...row, [key]: checked, [other]: checked ? false : row[other] }
//         : row
//     )));
//   }

//   /* ==================================================== scanning ========

//      A scan now goes to /api/barcode/scan with intent SELL, so the SERVER
//      decides whether the unit may be sold: it refuses one that is already
//      sold, one that is in transit on a transfer, and one held at another
//      location, and says which. The till previously searched the barcode LIST
//      and took the first row, which reported none of that - a barcode already
//      billed at the next counter came back looking perfectly sellable.

//      Falls back to the item master only when the code is not a barcode at
//      all, which is how a loose item or a search by name still reaches the
//      bill.
//      ==================================================================== */
//   /* ARROW UP / DOWN REORDER THE BILL.

//      The highlighted line (activeRow) swaps places with the one above or
//      below it, and stays highlighted so it can be walked further. Nothing
//      about the line changes - only its position on the bill.

//      Keys aimed at a real field are left alone: the Qty / RSP / Disc boxes
//      and the dropdowns use the arrows themselves. The scan box is the one
//      exception, because an arrow there does nothing - unless its suggestion
//      list is open. */
//   useEffect(() => {
//     function onKey(e) {
//       if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
//       if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
//       const el = e.target;
//       const tag = String(el?.tagName || '').toLowerCase();
//       const inField = tag === 'input' || tag === 'textarea' || tag === 'select' || el?.isContentEditable;
//       if (inField && el?.dataset?.scanTarget === undefined) return;
//       if (inField && itemSuggestions.length) return;
//       if (activeRow === null) return;

//       const to = activeRow + (e.key === 'ArrowUp' ? -1 : 1);
//       if (to < 0 || to >= items.length) return;
//       e.preventDefault();
//       setItems((rows) => {
//         const next = [...rows];
//         [next[activeRow], next[to]] = [next[to], next[activeRow]];
//         return next;
//       });
//       setActiveRow(to);
//     }
//     window.addEventListener('keydown', onKey);
//     return () => window.removeEventListener('keydown', onKey);
//   }, [activeRow, items.length, itemSuggestions.length]);

//   /* Esc = BILL IT. With items on the bill and nothing else open, Esc opens
//      the payment popup (Multiple Pay); Esc again closes it back to the bill.
//      Any other popup open (calculator, held bills, customer form, shipping,
//      image preview) keeps Esc for itself. */
//   /* MANDATORY BEFORE PAY (user, 21-10-2026): a sales person on every line
//      (the header pick fills new lines; each line can also be set on its own),
//      the cash counter and the cashier. Checked when Pay is clicked, before
//      the payment popup opens, and again on submit. '' = all present. */
//   const noSalesPerson = canReadSalesPerson ? items.filter((item) => !item.salesPerson).length : 0;
//   /* a quantity on every line - an MTR line can be left at 0 or "0." while typing (22-10-2026) */
//   const noQty = items.some((item) => !(Number(item.qty) > 0));
//   const overReturnQtyItem = items.find(
//     (item) => item.isReturn && Number(item.closing || 0) > 0 && Number(item.qty || 0) > Number(item.closing) + 0.0005
//   );
//   const payBlockMsg = noQty ? 'Please enter the quantity on every line.'
//     : overReturnQtyItem
//     ? `Return quantity for ${overReturnQtyItem.barcodeNo || overReturnQtyItem.name} cannot exceed ${overReturnQtyItem.closing}.`
//     : noSalesPerson
//     ? (noSalesPerson === items.length ? 'Please select the Sales Person.' : 'Please select the Sales Person on every line (' + noSalesPerson + ' line(s) missing).')
//     : !counter ? 'Please select the Cash Counter.'
//       : !String(cashier || '').trim() ? 'Cashier is missing - please log in again.' : '';
//   /* TOP SALES PERSON -> ROWS (user, 21-10-2026): picking it at the top also
//      sets it on the item rows already on the bill that are empty or still
//      carry the previous top pick; a row set by hand to someone else keeps
//      its own. New scans take the top pick as before. */
//   function pickHeaderSalesPerson(value) {
//     if (!canReadSalesPerson) return;
//     const previous = salesPerson;
//     setSalesPerson(value);
//     setItems((rows) => rows.map((row) => (!row.salesPerson || row.salesPerson === previous ? { ...row, salesPerson: value || '' } : row)));
//   }
//   function openPay() {
//     if (payBlockMsg) { setMsg(payBlockMsg); beep('err'); return; }
//     setShowMultiplePay(true);
//   }

//   useEffect(() => {
//     function onEsc(e) {
//       if (e.key !== 'Escape') return;
//       if (showMultiplePay) { e.preventDefault(); setShowMultiplePay(false); return; }
//       if (showCalc || showHolds || showCustomerForm || showShipping || previewImage) return;
//       if (!items.length) return;
//       e.preventDefault();
//       openPay();
//     }
//     window.addEventListener('keydown', onEsc);
//     return () => window.removeEventListener('keydown', onEsc);
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [showMultiplePay, showCalc, showHolds, showCustomerForm, showShipping, previewImage, items.length, payBlockMsg]);

//   const scannedCodes = useMemo(
//     () => items.filter((row) => !row.isReturn).map((row) => row.barcodeNo).filter(Boolean),
//     [items]
//   );
//   const scannedReturnCodes = useMemo(
//     () => items.filter((row) => row.isReturn).map((row) => row.barcodeNo).filter(Boolean),
//     [items]
//   );

//   /* The same list, but readable BEFORE React has re-rendered.

//      scannedCodes above is state-derived, and a scan is asynchronous: three
//      quick triggers of a scanner all start while `items` is still empty, all
//      send `scanned: []`, and the server's duplicate check has nothing to catch
//      them with - so one piece of stock lands on the bill three times.

//      This ref is appended the instant a line is accepted, so the second scan
//      sees the first. It is re-derived from `items` whenever they change, which
//      is what lets a removed row be scanned again and what clears it on Clear
//      Screen and after a sale. Sale and return barcodes are tracked separately
//      so returning and re-billing the same barcode in an exchange is allowed. */
//   const scannedRef = useRef([]);
//   useEffect(() => { scannedRef.current = scannedCodes; }, [scannedCodes]);
//   const scannedReturnRef = useRef([]);
//   useEffect(() => { scannedReturnRef.current = scannedReturnCodes; }, [scannedReturnCodes]);

//   const addScanned = useCallback(async (raw) => {
//     /* ALWAYS SEARCHED IN CAPITALS (user, 26-10-2026). The app shows every
//        text box in capitals (globals.css) but a small-letter value stayed
//        small, and the barcode match is exact - so a typed "7a3075" looked
//        like 7A3075 yet came back "No item or barcode found". Barcodes are
//        stored in capitals; item / name searches ignore case anyway. */
//     const query = String(raw || '').trim().toUpperCase();
//     if (!query) return;

//     /* An exchange line has to be traceable to the sale it is coming back
//        from, so the invoice number is collected before anything is scanned. */


//     if (!business || !location) {
//       setMsg('Choose the business and location before scanning.');
//       beep('err');
//       return;
//     }

//     /* When Exchange is active and either no return row is on the bill yet OR
//        the cashier toggled "Return Another Item", look up the sold item on its
//        original invoice; otherwise scan new replacement goods via SELL rules. */
//     const hasReturnRow = items.some((r) => r.isReturn);
//     const isReturnLeg = isExchange && (!hasReturnRow || exchangeScanMode === 'return');

//     if (isReturnLeg && exchangeInvoiceId) {
//       if (scannedReturnRef.current.some((b) => String(b).toUpperCase() === query)) {
//         setMsg(`Barcode ${query} is already on the return list for this exchange.`);
//         beep('err');
//         return;
//       }
//       setExchangeBusy(true);
//       try {
//         const res = await lookupReturn(query, scannedReturnRef.current, { invoiceId: exchangeInvoiceId });
//         if (!res.ok) { setMsg(res.error); beep('err'); return; }
//         let matchedRow = null;
//         try {
//           const qs = new URLSearchParams({ code: res.unit.barcodeNo || query, business, location: location || '' });
//           const recentRes = await fetch('/api/sell-pos/recent?' + qs, { cache: 'no-store' }).then((r) => r.json());
//           matchedRow = (recentRes.rows || []).find((r) => String(r._id) === String(exchangeInvoiceId)) || null;
//         } catch { /* fall back to unit values if recent metadata fetch fails */ }
//         const avail = Number(res.unit.returnableQty ?? matchedRow?.availableQty ?? 1);
//         addBarcodeUnit(res.unit, {
//           isReturn: true,
//           ...(matchedRow?.salesPerson ? { salesPerson: matchedRow.salesPerson } : {}),
//           ...(matchedRow && Number(matchedRow.rsp) >= 0 ? { rsp: matchedRow.rsp } : {}),
//           ...(matchedRow && Number(matchedRow.discountPct) >= 0 ? { discountPct: matchedRow.discountPct } : {}),
//           ...(avail > 0 && avail < 1 ? { qty: avail } : {}),
//         });
//         setExchangeScanMode('sale');
//       } finally {
//         setExchangeBusy(false);
//       }
//       return;
//     }

//     /* Exchange (first return): the piece decides the invoice, not the other way
//        round. Its past sales are listed and the operator picks one; the actual
//        return scan runs from that choice in takeExchangePick(). */
//     if (isReturnLeg) {
//       setExchangeBusy(true);
//       try {
//         const qs = new URLSearchParams({ code: query, business, location: location || '' });
//         const r = await fetch('/api/sell-pos/recent?' + qs, { cache: 'no-store' });
//         const d = await r.json();
//         const rows = d.rows || [];
//         if (!rows.length) {
//           setMsg(`No past sale found for "${query}".`);
//           beep('err');
//           return;
//         }
//         setExchangePick({ code: query, rows });
//         setCode('');
//       } catch {
//         setMsg('Could not look up past sales for that item.');
//         beep('err');
//       } finally {
//         setExchangeBusy(false);
//       }
//       return;
//     }

//     const res = await lookupBarcode(query, scannedRef.current);

//     if (res.ok) {
//       addBarcodeUnit(res.unit, { isReturn: false });
//       return;
//     }

//     /* A code the barcode engine does not recognise may still be an item
//        code or a product name - fall through to the item master. Anything
//        else is a real refusal and must be shown, not swallowed. */
//     if (res.code !== 'BARCODE_NOT_FOUND') {
//       setMsg(res.error);
      
//       beep('err');
//       return;
//     }

//     try {
//       const response = await fetch(`/api/item?perPage=10&business=${business}&search=${encodeURIComponent(query)}`);
//       const data = await response.json();
//       const hit = (data.rows || [])[0];
//       if (!hit) { setMsg(`No item or barcode found for "${query}"`); beep('err'); return; }

//       const detail = await fetch(`/api/item/${hit._id}/detail`).then((r) => r.json()).catch(() => ({}));
//       const item = detail.item || {};
//       const product = {
//         itemId: hit._id, barcodeNo: '', barcode: '',
//         code: item.itemCode || hit.itemCode || hit.name,
//         itemCode: item.itemCode || hit.itemCode || '',
//         name: item.name || hit.name,
//         description: item.description || hit.description || item.name || hit.name,
//         hsn: item.hsnCode || '', gst: Number(item.slabs?.[0]?.igst || 0), qty: 1,
//         rsp: Math.trunc(Number(item.rsp ?? hit.rsp ?? 0)), discountPct: 0, image: hit.image || '',
//         uom: item.uom || '', salesPerson: canReadSalesPerson ? (salesPerson || '') : '',
//       };
//       setItems((rows) => [{ ...product, isReturn: false }, ...rows]);
//       setActiveRow(0);
//       setSelectedProduct(product);
//       setCode(''); setMsg('');
//       beep('ok');
//     } catch {
//       setMsg('Item lookup failed');
//       beep('err');
//     }
//   }, [business, location, lookupBarcode, lookupReturn, scannedCodes, salesPerson, beep, isExchange, exchangeScanMode, exchangeInvoiceId, items, canReadSalesPerson]);

//   /* The physical scanner: listens on the window, so it works with focus
//      anywhere on the till - which is the requirement that the operator should
//      not have to click into the search box first. */
//   useScanner(addScanned, { enabled: Boolean(business && location) });

//   /* Kept as the name the search box and the suggestion list already call. */
//   function scan() { return addScanned(code); }

//   /* The operator has chosen which sale the piece is coming back from. The scan
//      runs now, against THAT invoice, so the engine still refuses a piece that
//      was not sold on it. The line inherits the sales person off the chosen sale
//      - a return belongs to whoever made it, not to whoever is at the till. */
//   async function takeExchangePick(row) {
//     if (Number(row.availableQty ?? 1) <= 0.0005) {
//       setMsg(`Barcode ${row.barcodeNo || exchangePick?.code || ''} on ${row.invoiceNo || 'this invoice'} has already been returned in full.`);
//       beep('err');
//       return;
//     }
//     setExchangeBusy(true);
//     try {
//       const res = await lookupReturn(
//         row.barcodeNo || exchangePick?.code || '',
//         scannedReturnRef.current,
//         { invoiceId: row._id }
//       );
//       if (!res.ok) { setMsg(res.error); beep('err'); return; }
//       setExchangeInvoiceId(row._id);
//       setExchangeParentNo(row.invoiceNo || '');
//       const avail = Number(res.unit.returnableQty ?? row.availableQty ?? row.qty ?? 1);
//       addBarcodeUnit(res.unit, {
//         isReturn: true,
//         ...(row.salesPerson ? { salesPerson: row.salesPerson } : {}),
//         ...(Number(row.rsp) >= 0 ? { rsp: row.rsp } : {}),
//         ...(Number(row.discountPct) >= 0 ? { discountPct: row.discountPct } : {}),
//         ...(row.discountAmt !== '' && row.discountAmt != null ? { discountAmt: row.discountAmt } : {}),
//         ...(avail > 0 && avail < 1 ? { qty: avail } : {}),
//       });
//       setExchangePick(null);
//       setExchangeScanMode('sale');
//       beep('ok');
//     } finally {
//       setExchangeBusy(false);
//     }
//   }

//   /* Adds a unit the server has just validated. Newest first, so the piece just
//      scanned is the top row and the operator does not have to look down a long
//      bill to confirm it landed.

//      Exchange is unaffected: isReturn is decided from what is already on the
//      bill, not from position, so the first piece scanned is still the return
//      however the rows are ordered - it just sits at the BOTTOM once other
//      lines are added on top of it. */
//   /* `overrides` lets the exchange leg carry values belonging to the ORIGINAL
//      sale rather than to current till state - the sales person being the one
//      that matters. */
//   function addBarcodeUnit(unit, overrides = {}) {
//     const lineIsReturn = Boolean(overrides.isReturn);
//     const activeRef = lineIsReturn ? scannedReturnRef : scannedRef;
//     const already = unit.barcodeNo
//       && activeRef.current.some((b) => String(b) === String(unit.barcodeNo));
//     if (already) {
//       setMsg(
//         lineIsReturn
//           ? `Barcode ${unit.barcodeNo} is already added as a return on this exchange.`
//           : 'Barcode ' + unit.barcodeNo + ' is already on this bill.'
//       );
//       beep('err');
//       setCode('');
//       setItemSuggestions([]);
//       return;
//     }
//     if (unit.barcodeNo) activeRef.current = [...activeRef.current, unit.barcodeNo];

//     const product = {
//       itemId: unit._id,
//       barcodeNo: unit.barcodeNo,
//       barcode: unit.barcodeNo,
//       code: unit.itemCode || unit.itemName,
//       itemCode: unit.itemCode || '',
//       name: unit.itemName || unit.description || unit.itemCode,
//       itemName: unit.itemName || unit.description || unit.itemCode,
//       description: unit.description || unit.itemName || '',
//       hsn: unit.hsn || '',
//       gst: Number(unit.gst || 0),
//       uom: unit.uom || '',
//       uomType: unit.uomType || '',
//       /* the label's group - decides whether the Stock - / + boxes are offered (30-10-2026) */
//       groupName: unit.groupName || '',
//       batchType: unit.batchType || '',
//       /* Always starts at 1 - the customer is usually buying one of what was
//          scanned, and a batch barcode holding 16 metres should not bill all 16
//          because it was passed over the scanner.

//          The unit's full quantity is still carried, as `closing` below: it is
//          the ceiling the stepper enforces, so 1 to 16 is reachable but 17 is
//          not. */
//       qty: 1,
//       /* This barcode's own stock quantity, straight off the barcodeLabel row
//          the server just validated - what prints as "Closing: n" and caps the
//          QTY stepper. Kept separate from `qty` above, which is the quantity
//          being SOLD and is edited by the operator. On a POS_RETURN scan the
//          server attaches `returnableQty` - the invoice's remaining returnable
//          amount - which wins here because stock qty is the wrong ceiling for
//          a return (a sold unit's stock row can hold less than was billed). */
//       closing: Number(unit.returnableQty ?? unit.availableQty ?? unit.qty) || 0,
//       /* whole rupees - the paise are dropped, as everywhere on the till */
//       rsp: Math.trunc(Number(unit.offerPrice || unit.rsp || 0)),
//       discountPct: 0,
//       image: unit.image || '',
//       grcNo: unit.grcNo || '',
//       salesPerson: canReadSalesPerson ? (salesPerson || '') : '',
//       ...(canReadSalesPerson ? overrides : { ...overrides, salesPerson: '' }),
//       isReturn: lineIsReturn,
//     };
//     setItems((rows) => [product, ...rows]);
//     setActiveRow(0);
//     setSelectedProduct(product);
//     setItemSuggestions([]);
//     setCode('');
//     setMsg('');

//     /* Where the cursor goes next depends on what was scanned.

//        BATCH  - one barcode stands for a whole lot, so the quantity is still
//                 unknown: the cursor lands in that row's Qty box, which clears
//                 itself ready to type.
//        UNIQUE - one barcode is one piece, quantity already known: the cursor
//                 goes straight back to the scan box for the next item.

//        Requested through state rather than moved here directly. The row does
//        not exist in the DOM until React has committed this update, and a
//        requestAnimationFrame can fire before that commit - which is why the
//        first attempt silently did nothing. The effect below runs after the
//        commit, when the input is really there. */
//     /* The jump into a BATCH row's Qty box is switched off (user,
//        13-10-2026): every scan, batch or unique, hands the cursor back to the
//        scan box. The cashier clicks the Qty box when a batch quantity needs
//        changing. The 'qty' target is left in the effect above, unused. */
//     setFocusAfterAdd('scan');
//     beep('ok');
//   }

//   /* The suggestion list hands over a row from the barcode list, which is a
//      display shape rather than a validated unit - so it goes back through the
//      same scan path instead of being trusted. */
//   function addBarcodeItem(barcodeHit) {
//     return addScanned(barcodeHit.barcodeNo || barcodeHit.itemCode);
//   }

//   const loadHolds = useCallback(async () => {
//     if (!business || !location) { setHolds([]); return; }
//     try {
//       const qs = new URLSearchParams({ business, location, finYear });
//       const r = await fetch('/api/pos-hold?' + qs, { cache: 'no-store' });
//       const d = await r.json();
//       setHolds(d.rows || []);
//     } catch { /* the badge is not worth an error banner */ }
//   }, [business, location, finYear]);

//   useEffect(() => { loadHolds(); }, [loadHolds]);

//   /* "Last Bill" label beside Main Reports (user, 21-10-2026) - the newest
//      bill number for this business / location / year. Saving a bill leaves
//      for the receipt, so loading on scope change is enough. */
//   const [lastBillNo, setLastBillNo] = useState('');
//   useEffect(() => {
//     if (!business) { setLastBillNo(''); return undefined; }
//     let live = true;
//     const qs = new URLSearchParams({ business, location: location || '', finYear });
//     fetch('/api/sell-pos/last?' + qs, { cache: 'no-store' })
//       .then((r) => r.json())
//       .then((d) => { if (live) setLastBillNo(d.invoiceNo || ''); })
//       .catch(() => { if (live) setLastBillNo(''); });
//     return () => { live = false; };
//   }, [business, location, finYear]);

//   /* Park the current bill and clear the screen for the next customer. */
//   async function holdBill() {
//     if (!items.length) { setMsg('Add an item before holding the bill.'); beep('err'); return; }
//     setHolding(true);
//     try {
//       const record = selectedCustomer || customerOptions.find((o) => o.value === customer)?.customer;
//       const r = await fetch('/api/pos-hold', {
//         method: 'POST',
//         headers: { 'Content-Type': 'application/json' },
//         body: JSON.stringify({
//           business, location, finYear,
//           data: {
//             date: saleDate,
//             customerId: canReadCustomer && customer !== 'walkin' ? customer : null,
//             customerName: canReadCustomer ? (customerOptions.find((o) => o.value === customer)?.label || '') : '',
//             customerContact: canReadCustomer ? (record?.billingMobile || '') : '',
//             customerSnapshot: canReadCustomer && customer !== 'walkin' ? (record || null) : null,
//             counterId: counter || null,
//             billingType: payMode,
//             exempted: 'NO',
//             salesPerson: canReadSalesPerson ? salesPerson : '',
//             items: canReadSalesPerson ? items : items.map(({ salesPerson: _sp, ...rest }) => rest),
//             shipping: Number(shipping || 0),
//             shippingDetails: computedShipping.enabled ? computedShipping : null,
//             totalAmount: netAmount,
//             totalQty: qty,
//           },
//         }),
//       });
//       const d = await r.json();
//       if (!r.ok) { setMsg(d.error || 'Could not hold this bill'); beep('err'); return; }

//       clearTill();
//       await loadHolds();
//       setMsg('Bill held at ' + d.holdNo + '. Resume it from Held.');
//       beep('ok');
//     } catch {
//       setMsg('Could not hold this bill');
//       beep('err');
//     } finally {
//       setHolding(false);
//     }
//   }

//   /* Everything the Hold and Clear Screen paths both have to reset. Kept in one
//      place so a new till field cannot be added to one and forgotten in the
//      other - which is how a "cleared" screen keeps the last customer. */
//   function clearTill() {
//     setItems([]);
//     scannedRef.current = [];
//     scannedReturnRef.current = [];
//     setActiveRow(null);
//     /* the next bill is a different bill, and may be a different customer */
//     setRedeemPoints(0);
//     setLoyalty(null);
//     setSelectedProduct(null);
//     setCustomer('walkin');
//     setSelectedCustomer(null);
//     setCounter('');
//     setPayMode('Cash');
//     setSalesPerson('');
//     setShippingDetails(emptyShipment());
//     setShippingDraft(emptyShipment());
//     setShippingDialogError('');
//     setLineDiscPct('');
//     setLineDiscAmt('');
//     setIsExchange(false);
//     setExchangeScanMode('return');
//     setExchangePick(null);
//     setExchangeInvoiceId('');
//     setExchangeParentNo('');
//     setExchangeReturnId('');
//     setExchangeReturnNo('');
//     setExchangeReason('Exchange');
//     if (isCashier && !editId) setSaleDate(todayYmd());
//   }

//   /* BILL IN PROGRESS SURVIVES A PAGE REFRESH (user, 22-10-2026). The lines
//      and the picks around them are kept in this browser's localStorage, one
//      copy per business / location / year, and put back when the till opens
//      on that scope with an empty bill. The copy is dropped when the bill is
//      emptied (Clear Screen, Hold, last line removed) and when it is saved,
//      so a billed sale can never come back. Stock is re-checked by the server
//      on save as always. */
//   const draftKey = business && location && userReady && user
//     ? `posTillDraft:${isCashier ? user.id + ':' : ''}${business}:${location}:${finYear}`
//     : '';
//   const draftLoadedRef = useRef('');      // the scope whose copy has been read
//   const draftJustLoadedRef = useRef(false);
//   useEffect(() => {
//     if (editId || exchangeReturnParam) return;
//     if (!draftKey || draftLoadedRef.current === draftKey) return;
//     draftLoadedRef.current = draftKey;
//     draftJustLoadedRef.current = true;
//     if (items.length) return;
//     try {
//       const saved = JSON.parse(window.localStorage.getItem(draftKey) || 'null');
//       if (!saved || !Array.isArray(saved.items) || !saved.items.length) return;
//       setItems(canReadSalesPerson ? saved.items : saved.items.map(({ salesPerson: _sp, ...rest }) => rest));
//       setActiveRow(null);
//       setSalesPerson(canReadSalesPerson ? (saved.salesPerson || '') : '');
//       setCounter(saved.counter || '');
//       setPayMode(saved.payMode || 'Cash');
//       if (saved.shippingDetails && typeof saved.shippingDetails === 'object') {
//         setShippingDetails({ ...emptyShipment(), ...saved.shippingDetails });
//       } else {
//         setShippingDetails({ ...emptyShipment(), legacyAmount: Number(saved.shipping || 0) });
//       }
//       setLineDiscPct(saved.lineDiscPct || '');
//       setLineDiscAmt(saved.lineDiscAmt || '');
//       setSelectedProduct(saved.selectedProduct || null);
//       if (canReadCustomer && saved.customer && saved.customer !== 'walkin' && saved.customerOption) {
//         setCustomerOptions((rows) => [saved.customerOption, ...rows.filter((r) => r.value !== saved.customerOption.value && r.value !== 'walkin')]);
//         setCustomer(saved.customer);
//         setSelectedCustomer(saved.selectedCustomer || null);
//       }
//     } catch { /* storage blocked or a bad copy - start empty */ }
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [draftKey]);
//   useEffect(() => {
//     if (editId || exchangeReturnParam || isExchange || items.some((r) => r.isReturn)) return;
//     if (!draftKey || draftLoadedRef.current !== draftKey) return;
//     /* the render that read the copy still has the empty bill - skip it so
//        the copy is not wiped before it lands */
//     if (draftJustLoadedRef.current) { draftJustLoadedRef.current = false; return; }
//     if (submittingRef.current) return;
//     try {
//       if (!items.length) { window.localStorage.removeItem(draftKey); return; }
//       const customerOption = customer !== 'walkin' ? customerOptions.find((o) => o.value === customer) || null : null;
//       window.localStorage.setItem(draftKey, JSON.stringify({
//         items, salesPerson, counter, payMode, shipping, shippingDetails, lineDiscPct, lineDiscAmt, selectedProduct,
//         customer, selectedCustomer, customerOption: customerOption && { value: customerOption.value, label: customerOption.label, customer: customerOption.customer },
//       }));
//     } catch { /* storage full or blocked - the bill still works, it just won't survive a refresh */ }
//   }, [draftKey, items, salesPerson, counter, payMode, shipping, shippingDetails, lineDiscPct, lineDiscAmt, selectedProduct, customer, selectedCustomer, customerOptions]);

//   /* Pull a parked bill back onto the screen. The hold is deleted as it is
//      resumed, so the same one cannot be opened at two counters and billed
//      twice. */
//   async function resumeHold(id) {
//     try {
//       const r = await fetch('/api/pos-hold/' + id, { cache: 'no-store' });
//       const d = await r.json();
//       if (!r.ok || !d.doc) { setMsg('That held bill is no longer available'); beep('err'); return; }

//       const h = d.doc;
//       const resumedItems = Array.isArray(h.items) ? h.items : [];
//       setItems(canReadSalesPerson ? resumedItems : resumedItems.map(({ salesPerson: _sp, ...rest }) => rest));
//       setActiveRow(null);
//       setRedeemPoints(0);
//       setLoyalty(null);
//       if (canReadCustomer && h.customerId) {
//         const resumedId = String(h.customerId);
//         const resumedSnap = h.customerSnapshot || null;
//         const resumedLabel = h.customerName
//           || (resumedSnap ? customerLabel(resumedSnap) : '')
//           || resumedId;
//         setCustomerOptions((rows) => [
//           { value: resumedId, label: resumedLabel, customer: resumedSnap },
//           ...rows.filter((row) => row.value !== resumedId && row.value !== 'walkin'),
//         ]);
//         setCustomer(resumedId);
//         setSelectedCustomer(resumedSnap);
//       } else {
//         setCustomer('walkin');
//         setSelectedCustomer(null);
//       }
//       setCounter(h.counterId ? String(h.counterId) : '');
//       setPayMode(h.billingType || 'Cash');
//       setSalesPerson(canReadSalesPerson ? (h.salesPerson || '') : '');
//       if (h.shippingDetails && h.shippingDetails.enabled) {
//         setShippingDetails({
//           ...DEFAULT_SHIPMENT_DETAILS,
//           ...h.shippingDetails,
//           amountInput: h.shippingDetails.amount ? String(h.shippingDetails.amount) : '',
//           legacyAmount: 0,
//         });
//       } else {
//         setShippingDetails({ ...emptyShipment(), legacyAmount: Number(h.shipping || 0) });
//       }
//       if (isCashier) setSaleDate(todayYmd());
//       else if (h.date) setSaleDate(String(h.date).slice(0, 10));

//       await fetch('/api/pos-hold/' + id, { method: 'DELETE' });
//       setShowHolds(false);
//       await loadHolds();
//       setMsg('');
//       beep('ok');
//     } catch {
//       setMsg('Could not resume that bill');
//       beep('err');
//     }
//   }

//   async function discardHold(id) {
//     if (!window.confirm('Discard this held bill?')) return;
//     await fetch('/api/pos-hold/' + id, { method: 'DELETE' }).catch(() => {});
//     await loadHolds();
//   }

//   function useExistingCustomer(existing) {
//     if (!existing?._id) return;
//     const id = String(existing._id);
//     const option = { value: id, label: customerLabel(existing), customer: existing };
//     setRedeemPoints(0);
//     setLoyalty(null);
//     setCustomerOptions([option, { value: 'walkin', label: 'Walk-in Customer' }]);
//     setCustomer(id);
//     setSelectedCustomer(existing);
//     setCustomerSearch('');
//     setCustomerFormError('');
//     setExistingCustomerMatches([]);
//     setShowCustomerForm(false);
//     setMsg('');
//   }

//   async function saveCustomer(event) {
//     event.preventDefault();
//     setCustomerFormError('');
//     setExistingCustomerMatches([]);
//     if (!customerForm.typeId) {
//       setCustomerFormError('Create a customer type in Customer Type master first.');
//       return;
//     }
//     setSavingCustomer(true);

//     const payload = customerForm.businessType === 'Registered'
//       ? {
//         ...customerForm,
//         firstName: String(customerForm.firstName || '').trim()
//           || String(customerForm.businessName || '').trim(),
//         prefix: '',
//         gender: '',
//       }
//       : { ...customerForm, gstNo: '', businessName: '' };

//     try {
//       const response = await fetch('/api/customer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ business, location, quick: true, data: payload }) });
//       const data = await response.json();
//       if (response.status === 409 && (data.existingCustomers?.length || data.existingCustomer)) {
//         const matches = Array.isArray(data.existingCustomers) && data.existingCustomers.length
//           ? data.existingCustomers
//           : [data.existingCustomer];
//         setExistingCustomerMatches(matches);
//         setCustomerFormError(data.error || 'A customer with this mobile number already exists.');
//         return;
//       }
//       if (!response.ok) throw new Error(data.errors ? Object.values(data.errors).join(', ') : data.error || 'Unable to save customer');
//       const savedCustomer = {
//         ...customerForm,
//         contactId: data.customer?.contactId || '',
//         _id: data.id,
//         typeId: data.customer?.typeId || customerForm.typeId,
//         scope: data.customer?.scope || '',
//         locationIds: data.customer?.locationIds || [],
//       };
//       const option = { value: data.id, label: customerLabel(savedCustomer), customer: savedCustomer };
//       setRedeemPoints(0);
//       setLoyalty(null);
//       setCustomerOptions([option, { value: 'walkin', label: 'Walk-in Customer' }]);
//       setCustomer(data.id);
//       setSelectedCustomer(savedCustomer);
//       setCustomerSearch('');
//       setShowCustomerForm(false);
//       setCustomerForm({ ...CUSTOMER_DEFAULTS, typeId: customerForm.typeId });
//       setMsg('');
//     } catch (error) { setCustomerFormError(error.message); } finally { setSavingCustomer(false); }
//   }

//   function closeCustomerForm() {
//     setShowCustomerForm(false);
//     setCustomerFormError('');
//     setExistingCustomerMatches([]);
//     setCustomerSearch('');
//     setCustomer('walkin');
//     setSelectedCustomer(null);
//     setRedeemPoints(0);
//     setLoyalty(null);
//   }

//   /* Opens a blank Add Customer form. Reached two ways: the "add" row the
//      dropdown offers when a searched phone number matches nobody, and the +
//      button next to the picker - the deployed till has both. Any digits already
//      typed into the search box are carried into Mobile so they are not retyped. */
//   function openCustomerForm() {
//     if (!canCreateCustomer) return;
//     setCustomerFormError('');
//     setExistingCustomerMatches([]);
//     setCustomer('walkin');
//     setSelectedCustomer(null);
//     setRedeemPoints(0);
//     setLoyalty(null);
//     setCustomerForm((current) => ({
//       ...CUSTOMER_DEFAULTS,
//       /* POS CUSTOMER is the default for every role; the operator may pick
//          any other Customer contact type before saving */
//       typeId: posTypeId || retailFirst(customerTypes) || current.typeId || '',
//       billingMobile: customerSearch.trim(),
//     }));
//     setShowCustomerForm(true);
//   }

//   /* The type options load asynchronously. If the modal is already open when
//      they arrive (or the role answer lands after it opened), a cashier's Type
//      box is re-pinned to POS CUSTOMER rather than left on whatever it had. */
//   useEffect(() => {
//     /* fill an EMPTY type with POS CUSTOMER once the options arrive - never
//        overwrite a type the operator already picked */
//     if (!showCustomerForm || !posTypeId) return;
//     setCustomerForm((current) => (
//       current.typeId ? current : { ...current, typeId: posTypeId }
//     ));
//   }, [isCashier, showCustomerForm, posTypeId]);

//   function selectCustomer(value) {
//     const option = customerOptions.find((row) => row.value === value);
//     if (option?.addCustomer) { openCustomerForm(); return; }
//     setRedeemPoints(0);
//     setLoyalty(null);
//     if (!value || value === 'walkin') {
//       setCustomer('walkin');
//       setSelectedCustomer(null);
//       setCustomerSearch('');
//       return;
//     }
//     setCustomer(value);
//     setSelectedCustomer(option?.customer || null);
//     setCustomerSearch('');
//   }

//   /* A line added in exchange mode is stock coming back, so its money and its
//      quantity both carry a minus. The row keeps a POSITIVE qty on screen - the
//      cashier counts pieces, not signed pieces - and the sign is applied here,
//      once, where every total is derived. */
//   const rows = items.map((row) => {
//     const sign = row.isReturn ? -1 : 1;
//     const gross = Number(row.rsp || 0) * Number(row.qty || 0);
//     /* TWO WAYS TO DISCOUNT A LINE, and the LAST BOX TYPED is the truth:
//        discountAmt is an explicit rupee figure (the Disc Amt column), discountPct
//        the percentage (Disc %). Typing one clears the other, so at most one is
//        ever set - an amount still wins if both somehow exist. The amount is
//        clamped to the line gross so a line can never go negative. */
//     const amtRaw = row.discountAmt;
//     const amtNum = amtRaw === '' || amtRaw == null ? NaN : Number(amtRaw);
//     const hasAmt = Number.isFinite(amtNum);
//     const amt = hasAmt ? Math.min(Math.max(amtNum, 0), gross) : 0;
//     const pct = Math.min(100, Math.max(0, Number(row.discountPct || 0) || 0));
//     const discountAmount = hasAmt
//       ? round2(sign * amt)
//       : round2(sign * gross * pct / 100);
//     /* net = gross - discount, not gross * (1 - pct): the two must sum to the
//        gross exactly, otherwise a percentage like 10.5 on 1165 leaves the
//        lineTotal a paisa away from discountAmount + net. */
//     const lineTotal = round2(sign * gross - discountAmount);
//     /* what the Disc % box shows: the typed text in pct mode; in amount mode
//        the percentage that reproduces the amount to 2dp - editing it switches
//        the line back to pct mode. */
//     const discountPctDisplay = hasAmt
//       ? (gross > 0 ? String(Math.round(Math.min(100, (amt / gross) * 100) * 100) / 100) : '')
//       : (row.discountPct ?? '');
//     return { ...row, discountAmount, lineTotal, discountPctDisplay };
//   });
//   const qty = roundStepQty(rows.reduce((sum, row) => sum + (row.isReturn ? -1 : 1) * Number(row.qty || 0), 0), 2);
//   /* The same total split into pieces and metres - 1 saree and 10.5 metres
//      is not 11.5 of anything. A barcoded line carries its own uomType; any
//      other line is read from its UOM text by uomTypeOf(), the app's one rule
//      for "is this metres" (the POS list's Qty Sold card uses the same). */
//   const qtyOf = (kind) => Math.round(rows.reduce((sum, row) => {
//     const stored = String(row.uomType || '').trim().toUpperCase();
//     const type = stored === 'PC' || stored === 'MTR' ? stored : uomTypeOf(row.uom);
//     return type === kind ? sum + (row.isReturn ? -1 : 1) * Number(row.qty || 0) : sum;
//   }, 0) * 100) / 100;
//   const qtyPc = qtyOf('PC');
//   const qtyMtr = qtyOf('MTR');
  
//   // sagar


//   // const billValue = rows.reduce((sum, row) => sum + row.lineTotal, 0);
//   // const tax = exempted ? 0 : rows.reduce((sum, row) => sum + row.lineTotal * Number(row.gst || 0) / 100, 0);
//   // /* Net amount = goods + tax + shipping. Every place that used to add
//   //    `billValue + tax` now reads this, so the footer, the Total Payable bar,
//   //    the payment dialog and the figure POSTed to the server cannot drift
//   //    apart once a shipping charge is on the bill. */
//   // const netAmount = billValue + tax + Number(shipping || 0);


















// ///////new code without tax add on top of bill value
//   const billValue = round2(rows.reduce((sum, row) => sum + row.lineTotal, 0));
//   /* RSP is GST-inclusive, as on the deployed till: the customer pays the
//      ticket price and the tax is backed OUT of it for the record, never added
//      on top. 295 at 5% bills 295, of which 14.05 is tax and 280.95 taxable. */
//   const tax = round2(rows.reduce((sum, row) => {
//     const rate = Number(row.gst || 0);
//     return sum + (row.lineTotal - row.lineTotal / (1 + rate / 100));
//   }, 0));
//   const taxableAmount = round2(billValue - tax);
//   /* Final Net Amount rounds once to the nearest whole rupee (>= 0.50 up, < 0.50 down)
//      without altering GST, taxable amount, discounts, or line totals. */
//   const rawNetAmount = round2(billValue + Number(shipping || 0));
//   const netAmount = roundRupee(rawNetAmount);




//   /* ------------------------------------------------------------------
//      LOYALTY POINTS.

//      Three things, all of which stay at nothing unless the business has an
//      active Loyalty Point master AND a named customer is on the bill: what
//      they hold, how much of it this bill may take, and how many the cashier
//      has chosen to spend.

//      The server decides all of it again on save. This is the screen agreeing
//      with the customer, not the authority on their balance - another counter
//      may have spent the same points while this bill was being rung up, and
//      that is refused there. See app/api/sell-pos/route.js.
//      ------------------------------------------------------------------ */
//   const [loyalty, setLoyalty] = useState(null);
//   const [redeemPoints, setRedeemPoints] = useState(0);

//   /* Clear any applied redemption immediately on business/customer switch so
//      stale values from the previous customer can never leak while re-checking. */
//   useEffect(() => {
//     setRedeemPoints(0);
//     setLoyalty(null);
//   }, [business, customer]);

//   useEffect(() => {
//     if (!business || !canReadCustomer) { setLoyalty(null); return undefined; }

//     let off = false;
//     const qs = new URLSearchParams({
//       business,
//       customer: customer === 'walkin' ? '' : customer,
//       amount: String(netAmount || 0),
//     });
//     if (saleDate) qs.set('date', saleDate);

//     fetch('/api/loyalty?' + qs, { cache: 'no-store' })
//       .then((r) => r.json())
//       .then((d) => {
//         if (off) return;
//         setLoyalty(d && d.active ? d : null);
//       })
//       .catch(() => { if (!off) setLoyalty(null); });

//     return () => { off = true; };
//   }, [business, customer, netAmount, saleDate, canReadCustomer]);

//   /* Eligible only when BOTH global loyalty is active AND the customer's
//      Contact Type has loyaltyPointsApplicable enabled. */
//   const loyaltyEligible = Boolean(
//     canReadCustomer && loyalty && loyalty.active && loyalty.eligible === true && customer !== 'walkin'
//   );

//   /* A choice cannot outlive what allows it. Switching customer, emptying the
//      bill or discounting it below the redemption minimum all change what may
//      be spent, and a figure left over from the previous state would be refused
//      on save with a message the cashier has no way to connect to what they
//      did. Trimmed rather than cleared, so a smaller allowance keeps as much of
//      the intent as it can. */
//   const maxRedeem = loyaltyEligible ? Number(loyalty.allowedPoints || 0) : 0;
//   useEffect(() => {
//     if (!loyaltyEligible) {
//       setRedeemPoints(0);
//       return;
//     }
//     setRedeemPoints((current) => (current > maxRedeem ? maxRedeem : current));
//   }, [loyaltyEligible, maxRedeem]);

//   const redeemAmount = loyaltyEligible ? round2(redeemPoints * Number(loyalty.pointsToInr || 0)) : 0;
//   /* what the customer actually hands over (negative = refund due on exchange) */
//   const payableAfterPoints = round2(netAmount < 0 ? netAmount : Math.max(0, netAmount - redeemAmount));

//   /* WHAT THIS BILL WILL EARN - shown before it is rung up, so the cashier can
//      answer "how many will I get" without guessing.

//      Uses the unrounded Taxable Amount (less any redeemed loyalty amount so
//      spending points does not earn more of them) and rounds ONLY the final
//      loyalty points result to the nearest whole number (>= 0.50 up, < 0.50 down). */
//   const earnPreview = (() => {
//     const earnBase = Math.max(0, Number(taxableAmount || 0) - redeemAmount);
//     if (!loyaltyEligible || earnBase <= 0) return 0;
//     /* the six-field master: one point per every purchaseAmountForOnePoint
//        rupees. The percentage arithmetic below only serves a config saved
//        before that master and never re-saved. */
//     if (loyalty.perAmountModel) {
//       const per = Number(loyalty.purchaseAmountForOnePoint || 0);
//       return per > 0 ? Math.round(earnBase / per + Number.EPSILON) : 0;
//     }
//     const pct = Number(loyalty.earningPercentage || 0);
//     if (pct <= 0) return 0;
//     const min = Number(loyalty.minPurchaseAmount || 0);
//     if (min > 0 && earnBase < min) return 0;
//     const cap = Number(loyalty.maxRewardPoint || 0);
//     const points = Math.round((earnBase * pct) / 100 + Number.EPSILON);
//     return Math.max(0, cap > 0 ? Math.min(points, cap) : points);
//   })();

//   const balanceAfterBill = loyaltyEligible
//     ? Math.max(0, Number(loyalty.balance || 0) - redeemPoints + earnPreview)
//     : 0;

//   const timeStr = (() => {
//     if (!now) return '';
//     const hours24 = now.getHours();
//     const minutes = String(now.getMinutes()).padStart(2, '0');
//     const suffix = hours24 < 12 ? 'AM' : 'PM';
//     const hours12 = hours24 % 12 || 12;
//     return `${hours12}:${minutes} ${suffix}`;
//   })();

//   async function submitPayment(paymentData) {
//     /* ONE SAVE PER BILL (user, 22-10-2026): a second Submit click while the
//        first is still saving made a second invoice. The ref locks at once
//        (state alone updates too late for a quick double click); it is let go
//        only on an error - on success the till leaves for the receipt. */
//     if (submittingRef.current) return;
//     const hasReturnLines = items.some((row) => row.isReturn);
//     if (!items.length || (!hasReturnLines && !exchangeReturnId && netAmount <= 0)) {
//       setMsg('Add an item before submitting payment.');
//       return;
//     }
//     /* the same mandatory check as openPay(), again on submit (user,
//        21-10-2026). The popup closes so the message is seen. */
//     if (payBlockMsg) { setShowMultiplePay(false); setMsg(payBlockMsg); beep('err'); return; }
//     const activeShipment = paymentData.shipmentDetails || shippingDetails;
//     const shipCheck = validateShipmentInput(activeShipment);
//     if (!shipCheck.ok) {
//       setMsg(shipCheck.error);
//       beep('err');
//       return;
//     }
//     const shipTotals = computeShipmentTotals(activeShipment, { isInterstate });
//     const shipAmtToSend = shipTotals.enabled
//       ? shipTotals.totalAmount
//       : round2(Number(activeShipment?.legacyAmount || 0));
//     submittingRef.current = true;
//     setSubmitting(true);
//     try {
//       const paid = paymentData.payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
//       const customerRecord = canReadCustomer
//         ? (selectedCustomer || customerOptions.find((option) => option.value === customer)?.customer)
//         : null;
//       const submitItems = canReadSalesPerson
//         ? items
//         : items.map(({ salesPerson: _sp, ...rest }) => rest);
//       const response = await fetch(editId ? `/api/sell-pos/${editId}` : '/api/sell-pos', {
//         method: editId ? 'PUT' : 'POST',
//         headers: { 'Content-Type': 'application/json' },
//         body: JSON.stringify({
//           business, location, finYear,
//           data: {
//             date: saleDate, finYear,
//             customerId: canReadCustomer && customer !== 'walkin' ? customer : null,
//             customerContact: canReadCustomer ? (customerRecord?.billingMobile || '') : '',
//             customerSnapshot: canReadCustomer && customer !== 'walkin' ? (customerRecord || null) : null,
//             counterId: counter || null,
//             billingType: payMode,
//             exempted: 'NO',
//             items: submitItems,
//             payments: paymentData.payments,
//             sellNote: paymentData.sellNote,
//             staffNote: paymentData.staffNote,
//             salesChannel: paymentData.salesChannel || '',
//             shipping: shipAmtToSend,
//             shippingDetails: shipTotals.enabled ? shipTotals : null,
//             totalAmount: netAmount,
//             paid,
//             exchangeInvoiceId: !editId && exchangeInvoiceId ? exchangeInvoiceId : undefined,
//             exchangeReturnId: !editId && exchangeReturnId ? exchangeReturnId : undefined,
//             exchangeReason: !editId && (isExchange || hasReturnLines) ? exchangeReason : undefined,
//             /* the server re-reads the balance and the master and decides for itself; this is the request, not the ruling */
//             loyaltyRedeemPoints: loyaltyEligible ? redeemPoints : 0,
//             loyaltySchemeId: loyaltyEligible ? (loyalty?.schemeId || '') : '',
//           },
//         }),
//       });
//       const data = await response.json();
//       if (!response.ok) throw new Error(data.error || 'Unable to save POS invoice');
//       /* billed - the refresh copy of this bill must not come back */
//       try { if (draftKey) window.localStorage.removeItem(draftKey); } catch { /* nothing kept */ }
//       setShowMultiplePay(false);
//       /* straight to the receipt, ready to print (user, 12-10-2026); its
//          Close button returns to the POS list as before */
//       router.push(data.id ? '/admin/transaction/sell/pos/print/' + data.id : '/admin/transaction/sell/pos');
//     } catch (error) {
//       submittingRef.current = false;
//       setSubmitting(false);
//       setMsg(error.message);
//     }
//   }

//   return (
//     <div className="pos-till fixed inset-0 z-50 flex flex-col overflow-auto bg-white">
//       {/* TOP AREA (user, 21-10-2026): the scanned item's photo moved out of
//           the header into its own column on the right, spanning the header
//           and the date / customer row, so it can be shown bigger.
//           (user, 27-10-2026) the three rows spread evenly down the photo's
//           height, so there is no empty gap under the Cash row - layout only */}
//       <div className="flex items-stretch"><div className="flex min-w-0 flex-1 flex-col justify-evenly pb-2">
//       <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-[13.5px]">{/* The till fills the screen and has no sidebar, so without this the only
//           way out is the browser's own Back. It goes to the POS list - the
//           screen whose ADD button opens this one - and carries the scope so the
//           list lands on the same business, location and year. */}<button type="button" aria-label="Back to POS list" title="Back to POS list" className="flex h-8 w-9 items-center justify-center rounded border border-line bg-white text-ink hover:bg-pillgrey" onClick={() => router.push(`/admin/transaction/sell/pos?business=${business || ''}&location=${location || ''}&finYear=${finYear || ''}`)}><Icon name="back" size={16} /></button><span className="text-inkmuted">Business:</span><select className="f-input w-64 disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" value={business} disabled={isCompanyLocked} onChange={(e) => changeBusiness(e.target.value)}><option value="">Select business</option>{businesses.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><span className="text-inkmuted">Location:</span><select className="f-input w-64 disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" value={location} onChange={(e) => changeLocation(e.target.value)} disabled={!business || isLocationLocked}><option value="">Select location</option>{locations.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><span className="flex items-center gap-1.5 whitespace-nowrap text-cell">{timeStr}</span>{/* calculator sits beside the clock */}<div className="relative"><button type="button" aria-label="Calculator" title="Calculator" className={'flex h-8 w-9 items-center justify-center rounded ' + (showCalc ? 'bg-[#dbe6f7] text-brand' : 'bg-brand text-white')} onClick={() => setShowCalc((v) => !v)}><Icon name="calculator" size={15} /></button>{showCalc && <Calculator onClose={() => setShowCalc(false)} />}</div>{canReadMasterStockReport && (/* Main Reports, in a tab of its own so the bill in progress stays put */<button type="button" title="Main Reports - Master Stock Report" className="flex h-8 items-center gap-1.5 rounded bg-brand px-2.5 text-[12.5px] font-semibold text-white hover:opacity-90" onClick={() => window.open('/admin/report/master-stock-report', '_blank')}><Icon name="chart" size={14} /> Main Reports</button>)}{/* last bill number (user, 21-10-2026) */}<span className="flex h-8 items-center rounded border border-line bg-[#f3f4f6] px-2.5 text-[12.5px] font-semibold text-ink" title="Last bill number">Last Bill:&nbsp;<span className="text-brand">{lastBillNo || '-'}</span></span><span className="flex-1" />{/* The four buttons that sat after the Calculator - refresh, register,
//           ledger and a chevron - are gone. They carried no onClick at all, so
//           every one of them was a dead control: it looked pressable and did
//           nothing. The Calculator above is the only one of the five that was
//           ever wired, and it stays. */}</div>
//       <div className={'grid grid-cols-1 gap-2 px-4 ' + ((canReadSalesPerson && canReadCustomer) ? 'md:grid-cols-[1fr_1fr_0.85fr_0.7fr]' : (canReadSalesPerson || canReadCustomer) ? 'md:grid-cols-[1fr_1fr_0.7fr]' : 'md:grid-cols-[1fr_0.7fr]')}><input className="f-input disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="date" value={saleDate} disabled={dateLocked} title={dateLocked ? 'Cashier cannot change the invoice date' : undefined} onChange={(e) => { if (!dateLocked) setSaleDate(e.target.value); }} />{canReadSalesPerson && <MultiSelect mode="single" options={salesPeople} value={salesPerson} placeholder="Sales Person" onChange={pickHeaderSalesPerson} />}{canReadCustomer && <div className="flex items-center gap-2"><div className="min-w-0 flex-1"><MultiSelect mode="single" options={customerOptions} value={customer} placeholder="Walk-in Customer / phone number" filterLocally={false} onSearch={setCustomerSearch} onChange={selectCustomer} /></div></div>}<input className="f-input" value={cashier} readOnly /></div>
//       <div className="mt-2 grid grid-cols-1 items-center gap-2 px-4 md:grid-cols-[1fr_1.5fr_1fr_auto]"><select className="f-input" value={payMode} onChange={(e) => setPayMode(e.target.value)}>{PAYMENT_MODES.map((mode) => <option key={mode}>{mode}</option>)}</select><div className="relative"><input ref={scanRef} data-scan-target="" className="f-input" placeholder="Scan barcode, or type a product name / SKU" value={code} /* typed in CAPITALS (user, 26-10-2026) - the screen only showed capitals, the value stayed as typed */ onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => { if (['Enter', 'F9', 'Tab'].includes(e.key)) { e.preventDefault(); scan(); } }} />{scanBusy && <span className="absolute right-2 top-2 text-[11px] text-inkmuted">checking...</span>}{itemSuggestions.length > 0 && <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-auto rounded border border-line bg-white shadow-lg">{itemSuggestions.map((item) => <button type="button" key={item._id} className="flex w-full items-center gap-2 border-b border-line px-3 py-2 text-left text-[12px] hover:bg-[#f4f7fb]" onClick={() => addBarcodeItem(item)}><ProductImage src={item.productImageUrl} alt={item.itemId || item.itemCode} size={44} /><span className="min-w-0 flex-1"><b className="block truncate">{item.itemId || item.description || item.itemCode}</b><span className="text-inkmuted">{item.barcodeNo} · RSP {money(item.rsp)}{item.availableQty ? ' · ' + item.availableQty + ' ' + (item.uom || '') + ' avail' : ''}</span></span></button>)}</div>}</div><select className="f-input disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" value={counter} disabled={counterLocked} title={counterLocked ? 'Your assigned cash counter' : undefined} onChange={(e) => setCounter(e.target.value)}><option value="">Select Cash Counter</option>{counterChoices.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><div className="flex items-center gap-3 whitespace-nowrap"><button type="button" className="btn bg-danger px-2 py-1 text-white disabled:opacity-50" title={!canPosReturn ? 'Requires POS Return permission' : (editId ? 'Return or exchange items from this invoice' : 'Process a customer return against a previous bill')} disabled={permsReady && !canPosReturn} onClick={() => { if (!canPosReturn) { setMsg('You do not have permission to process POS returns.'); beep('err'); return; } if (editId) { setReturnModalExchangeHint(false); setShowReturnModal(true); return; } const activeCode = activeRow !== null ? (items[activeRow]?.barcodeNo || '') : ''; const qs = new URLSearchParams({ business: business || '', location: location || '', finYear: finYear || '' }); if (customer && customer !== 'walkin') qs.set('customer', customer); if (activeCode) qs.set('barcode', activeCode); const w = window.open(`/admin/transaction/sell/pos-return/add?${qs}`, '_blank'); if (w) { try { w.opener = null; } catch { /* cross-origin */ } } }}><Icon name="undo" size={13} /> Return / Refund</button><label className={'flex items-center gap-1 ' + (permsReady && !canPosReturn ? 'cursor-not-allowed opacity-50' : 'cursor-pointer')} title={!canPosReturn ? 'Requires POS Return permission' : (editId ? 'Return an item from this invoice and start a new exchange sale' : 'Take goods back against a previous bill')}><input type="checkbox" disabled={permsReady && !canPosReturn} checked={isExchange} onChange={(e) => { if (!canPosReturn) { setMsg('You do not have permission to process POS returns / exchanges.'); beep('err'); return; } if (editId) { setReturnModalExchangeHint(true); setShowReturnModal(true); return; } setIsExchange(e.target.checked); setExchangeScanMode('return'); setExchangePick(null); if (!e.target.checked && !items.some((r) => r.isReturn)) { setExchangeInvoiceId(''); setExchangeParentNo(''); setExchangeReturnId(''); setExchangeReturnNo(''); } }} /> Exchange</label></div></div>
//       </div>{selectedProduct && <div className="flex shrink-0 flex-col items-center justify-center gap-1 border-l border-line px-4 py-2"><ProductImage src={selectedProduct.image} alt={selectedProduct.name} size={170} width={300} onOpen={() => setPreviewImage({ src: selectedProduct.image, alt: selectedProduct.name })} /><span className="max-w-[300px] truncate text-[12px] font-semibold">{selectedProduct.barcode || selectedProduct.code}</span></div>}</div>
//       {/* The customer summary strip that used to sit here - name, contact id,
//           phone, Bills / Spent / Last, and an expandable purchase history - has
//           been taken out at the counter's request. Picking a customer now only
//           fills the picker above.

//           CustomerProfilePanel itself is untouched and still used elsewhere;
//           removing the render also stops the /api/customer/<id>/history call it
//           made on every customer change, which is why the row used to sit on
//           "Loading history..." for a moment. */}
//       {previewImage && <div className={'fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-6' + (previewImage.hover ? ' pointer-events-none' : '')} onClick={() => setPreviewImage(null)}><div className="relative max-h-[70vh] max-w-2xl rounded bg-white p-2 shadow-2xl" onClick={(e) => e.stopPropagation()}>{!previewImage.hover && <button type="button" aria-label="Close image preview" className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white" onClick={() => setPreviewImage(null)}><Icon name="x" size={16} /></button>}<FallbackImg src={previewImage.src} alt={previewImage.alt} className="max-h-[65vh] max-w-[60vw] object-contain" /></div></div>}
//       {editId && (
//         <div className="mx-4 mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-[#bfd7ff] bg-[#eef5ff] px-3 py-2 text-[12.5px] text-ink">
//           <div>
//             <b>Editing Invoice {editMeta?.invoiceNo || editId}</b>
//             <span className="ml-2 text-inkmuted">Only prices, discounts &amp; notes save directly. Click <b>Return / Refund</b> or <b>Exchange</b> above to process product returns cleanly.</span>
//             {editMeta?.returns?.length > 0 && (
//               <span className="ml-2 font-medium text-[#92400e]">
//                 · Returns: {editMeta.returns.map((r) => `${r.invoiceNo} (${money(r.refundAmount)})`).join(', ')}
//               </span>
//             )}
//           </div>
//           {canPosReturn && (
//             <div className="flex items-center gap-2">
//               <button type="button" className="btn h-7 bg-danger px-2 text-[12px] text-white" onClick={() => { setReturnModalExchangeHint(false); setShowReturnModal(true); }}>
//                 <Icon name="undo" size={12} /> Process Return
//               </button>
//               <button type="button" className="btn h-7 bg-[#2563a9] px-2 text-[12px] text-white" onClick={() => { setReturnModalExchangeHint(true); setShowReturnModal(true); }}>
//                 <Icon name="shuffle" size={12} /> Exchange Item
//               </button>
//             </div>
//           )}
//         </div>
//       )}
//       {!editId && (isExchange || exchangeReturnId) && (exchangeParentNo || exchangeReturnNo) && (
//         <div className="mx-4 mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-[#fde68a] bg-[#fffbeb] px-3 py-2 text-[12.5px] text-[#92400e]">
//           <div>
//             <b>Exchange Mode</b>
//             {exchangeParentNo && <span> · Returning from <b>{exchangeParentNo}</b></span>}
//             {exchangeReturnNo && <span> · Credit Note <b>{exchangeReturnNo}</b></span>}
//             {!exchangeReturnId && exchangeInvoiceId && (
//               <span className="ml-2 font-semibold">
//                 {exchangeScanMode === 'return'
//                   ? '· Scan the returned barcode from this bill'
//                   : '· Scanning new / replacement items'}
//               </span>
//             )}
//           </div>
//           {!exchangeReturnId && exchangeInvoiceId && isExchange && (
//             <div className="flex items-center gap-2">
//               {exchangeScanMode === 'return' ? (
//                 <button
//                   type="button"
//                   className="btn h-7 bg-[#2563a9] px-2.5 text-[12px] text-white"
//                   onClick={() => { setExchangeScanMode('sale'); scanRef.current?.focus(); }}
//                 >
//                   Scan Replacement Item
//                 </button>
//               ) : (
//                 <button
//                   type="button"
//                   className="btn h-7 bg-danger px-2.5 text-[12px] text-white"
//                   onClick={() => { setExchangeScanMode('return'); scanRef.current?.focus(); }}
//                 >
//                   + Return Another Item
//                 </button>
//               )}
//             </div>
//           )}
//         </div>
//       )}
//       {msg && <div className="mx-4 mt-2 flash flash-err whitespace-pre-line">{msg}</div>}
//       <div className="mt-3 flex-1 overflow-x-auto px-4"><table className="dt"><thead><tr>{['Sl. No.', 'Stock', 'Barcode', 'Print Description', 'Item Code', 'HSN', 'GST%', 'Qty', 'RSP Price', ...(canDiscount ? ['Disc %', 'Disc Amt'] : []), 'Net Amount', ...(canReadSalesPerson ? ['Sales Person'] : []), 'Image', ''].map((heading) => <th key={heading} className={'!whitespace-normal !leading-tight' + (heading === 'Sl. No.' ? ' !w-12 !px-1.5 !text-center' : '') + (heading === 'Print Description' ? ' !w-[250px]' : '') + (heading === 'Qty' ? ' !w-[180px]' : '')}>{heading}</th>)}</tr></thead><tbody>{rows.length === 0 ? <tr><td colSpan={canDiscount ? (canReadSalesPerson ? 15 : 14) : (canReadSalesPerson ? 13 : 12)} className="dt-empty">No Items Added</td></tr> : rows.map((row, index) => <tr key={`${row.itemId}-${index}`} className={'cursor-pointer ' + (index === activeRow ? '!bg-[#ffe08a] outline outline-2 -outline-offset-2 outline-[#e0a800]' : '!bg-[#FFF3CD]')} onClick={() => { setSelectedProduct(row); setActiveRow(index); }}><td className={'!w-12 !px-1.5 !text-center'}>{index + 1}</td><td>{/* ONE STOCK COLUMN, two ticks. They were two columns headed Stock Issue and Stock Addition, which read as two unrelated settings when they are one question with two answers - and the pair is already exclusive, so ticking Add clears Issue. Nothing about that changed here; this is the same two checkboxes and the same handler under one heading. The click guard moves to the wrapper so it still covers both, and now the labels too - a label click must tick the box, not select the row behind it. */}<span className="flex items-center justify-center gap-3" onClick={(e) => e.stopPropagation()}><label className={'flex items-center gap-1 leading-none ' + (stockAdjustable(row) ? 'cursor-pointer' : 'cursor-not-allowed opacity-40')} title={row.isReturn ? 'Exchange item - stock is locked' : !canAdjustStock ? 'Stock adjustment requires Adjust Stock permission' : undefined}><input type="checkbox" disabled={!stockAdjustable(row)} checked={!!row.stockIssue} onChange={(e) => setStockFlag(index, 'stockIssue', e.target.checked)} /></label><button type="button" className={'-ml-2 inline-flex items-center text-danger ' + (stockAdjustable(row) ? 'cursor-pointer' : 'cursor-not-allowed opacity-40')} disabled={!stockAdjustable(row) || row.isReturn || Number(row.qty || 0) <= 0.25} title="Subtract 0.25 from Qty" aria-label="Subtract 0.25 from quantity" onClick={() => { const next = roundStepQty(Number(row.qty || 0) - 0.25, 2); const val = (next < 0.25 ? 0.25 : next).toFixed(2); updateItem(index, 'qty', val); reportStockPress(row, row.qty, val); }}><Icon name="minus" size={14} stroke={2.5} /></button><label className={'flex items-center gap-1 leading-none ' + (stockAdjustable(row) ? 'cursor-pointer' : 'cursor-not-allowed opacity-40')} title={row.isReturn ? 'Exchange item - stock is locked' : !canAdjustStock ? 'Stock adjustment requires Adjust Stock permission' : undefined}><input type="checkbox" disabled={!stockAdjustable(row)} checked={!!row.stockAddition} onChange={(e) => setStockFlag(index, 'stockAddition', e.target.checked)} /></label><button type="button" className={'-ml-2 inline-flex items-center text-okgreen ' + (stockAdjustable(row) ? 'cursor-pointer' : 'cursor-not-allowed opacity-40')} disabled={!stockAdjustable(row) || row.isReturn} title="Add 0.25 to Qty" aria-label="Add 0.25 to quantity" onClick={() => { const val = roundStepQty(Number(row.qty || 0) + 0.25, 2).toFixed(2); updateItem(index, 'qty', val); reportStockPress(row, row.qty, val); }}><Icon name="plus" size={14} stroke={2.5} /></button></span></td><td className={row.isReturn ? '!text-danger font-semibold' : undefined}>{row.barcode || row.barcodeNo || '-'}{row.isReturn && <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-wide">Return</span>}</td><td>{row.description || row.printDescription || row.name || '-'}</td><td>{row.itemCode || (row.code && row.code !== (row.description || row.printDescription || row.name || '') ? row.code : '') || '-'}</td><td>{row.hsn}</td><td>{gstPct(row.gst)}</td><td>{(() => { const cfg = posQtyConfig(row); const closing = row.closing; const known = closing !== undefined && closing !== null; const numQty = Number(row.qty || 0); const over = !row.isReturn && known && numQty > Number(closing); const atMin = numQty <= cfg.min; return (<div className="flex flex-col items-center gap-1" onClick={(e) => e.stopPropagation()}><div className="flex items-center justify-center gap-1"><button type="button" aria-label="Decrease quantity" title={atMin ? `Minimum quantity is ${cfg.min} ${cfg.unit}` : `Decrease by ${cfg.step} ${cfg.unit}`} className="inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded border border-[#dc2626] bg-[#dc2626] text-[15px] font-bold leading-none text-white transition-colors hover:border-[#b91c1c] hover:bg-[#b91c1c] active:bg-[#991b1b] focus:outline-none focus:ring-2 focus:ring-red-400 disabled:cursor-not-allowed disabled:border-[#f87171] disabled:bg-[#f87171] disabled:opacity-60" disabled={atMin || (Boolean(row.isReturn) && !posQtyConfig(row).allowDecimal && Number(row.closing || 0) <= 1)} onClick={() => updateItem(index, 'qty', stepPosQty(row.qty, -1, row))}>−</button><input data-qty-row={index} disabled={Boolean(row.isReturn) && !posQtyConfig(row).allowDecimal && Number(row.closing || 0) <= 1} title={row.isReturn ? 'Exchange return quantity (max ' + (row.closing || 1) + ')' : undefined} className={'f-input w-16 text-center disabled:cursor-not-allowed disabled:bg-[#f3f4f6]' + (over ? ' border-[#d97706] bg-[#fffbeb] font-semibold text-[#92400e]' : '')} /* MTR lines take decimals - 0.25, 0.50, 12.75; a text box with the decimal keypad, filtered below */ type={cfg.allowDecimal ? 'text' : 'number'} inputMode={cfg.allowDecimal ? 'decimal' : undefined} min={String(cfg.min)} step={String(cfg.step)} value={row.qty} onWheel={(e) => e.currentTarget.blur()} onFocus={(e) => e.target.select()} onBlur={() => { if (String(row.qty ?? '').trim() === '' || !(Number(row.qty) > 0)) updateItem(index, 'qty', fallbackPosQty(row)); }} /* Enter finishes the quantity and hands the cursor back to the scan box for the next barcode. A box left empty falls back to 1 so a line cannot bill at zero. */ onKeyDown={(e) => { if (e.key !== 'Enter') return; e.preventDefault(); if (String(row.qty ?? '').trim() === '' || !(Number(row.qty) > 0)) updateItem(index, 'qty', fallbackPosQty(row)); scanRef.current?.focus(); }} /* Manual entry allows any positive qty (including > closing ERP stock for physically verified stock) without negative values. */ onChange={(e) => { const v = e.target.value; if (cfg.allowDecimal) { if (/^\d*\.?\d{0,2}$/.test(v)) updateItem(index, 'qty', v.startsWith('.') ? '0' + v : v); return; } updateItem(index, 'qty', v === '' ? '' : (Number(v) < 1 ? 1 : v)); }} /><button type="button" aria-label="Increase quantity" title={`Increase by ${cfg.step} ${cfg.unit}`} className="inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded border border-[#16a34a] bg-[#16a34a] text-[15px] font-bold leading-none text-white transition-colors hover:border-[#15803d] hover:bg-[#15803d] active:bg-[#166534] focus:outline-none focus:ring-2 focus:ring-green-400 disabled:cursor-not-allowed disabled:opacity-50" disabled={Boolean(row.isReturn) && (Number(row.qty || 0) >= Number(row.closing || 1) || (!posQtyConfig(row).allowDecimal && Number(row.closing || 0) <= 1))} onClick={() => updateItem(index, 'qty', stepPosQty(row.qty, 1, row))}>+</button></div><span className="text-[11px] text-inkmuted">{known ? (row.isReturn ? `Returnable: ${closing} ` : `Closing: ${closing} `) : ''}{cfg.unit}</span>{over && (<span role="status" className="max-w-[175px] rounded bg-[#fef3c7] px-1.5 py-0.5 text-center text-[10px] font-medium leading-tight text-[#92400e]">⚠ Billing quantity exceeds ERP closing stock. Please verify physical stock.</span>)}</div>); })()}</td><td><input className="f-input w-full min-w-0 disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="number" min="0" step="1" disabled={!!row.isReturn} title={row.isReturn ? 'Exchange item - RSP price is locked' : undefined} value={row.rsp === '' ? '' : Math.trunc(Number(row.rsp || 0))} onWheel={(e) => e.currentTarget.blur()} /* whole rupees - anything after the point is dropped as it is typed */ onChange={(e) => { const v = e.target.value; updateItem(index, 'rsp', v === '' ? '' : Math.max(0, Math.trunc(Number(v)))); }} /></td>{canDiscount && (<><td><input className="f-input w-full min-w-0 disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="number" min="0" max="100" step="0.01" disabled={!!row.isReturn} title={row.isReturn ? 'Exchange item - discount is locked' : 'Discount % - decimals allowed, Disc Amt calculates automatically'} value={row.discountPctDisplay ?? ''} onWheel={(e) => e.currentTarget.blur()} /* the raw text is kept so "15." and "15.03" survive typing; the 0-100 clamp lives in the row math */ onChange={(e) => { const v = e.target.value; if (v !== '' && !/^\d*\.?\d{0,2}$/.test(v)) return; updateItem(index, 'discountAmt', ''); updateItem(index, 'discountPct', v === '' ? '' : (Number(v) > 100 ? '100' : v)); }} /></td><td><input className="f-input w-full min-w-0 disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="number" min="0" step="0.01" disabled={!!row.isReturn} title={row.isReturn ? 'Exchange item - discount is locked' : 'Discount amount in rupees - Disc % calculates automatically'} value={row.discountAmt !== '' && row.discountAmt != null ? row.discountAmt : (row.discountAmount ?? '')} onWheel={(e) => e.currentTarget.blur()} /* the last box typed wins: an amount here is the line discount and the % box shows the matching percentage */ onChange={(e) => { const v = e.target.value; if (v !== '' && !/^\d*\.?\d{0,2}$/.test(v)) return; const gross = Number(row.rsp || 0) * Number(row.qty || 0); const amt = v === '' ? 0 : Math.max(0, Number(v) || 0); const eff = gross > 0 ? Math.min(amt, gross) : amt; updateItem(index, 'discountAmt', v); updateItem(index, 'discountPct', v === '' ? '' : (gross > 0 ? Math.min(100, (eff / gross) * 100) : 0)); }} /></td></>)}<td className={row.isReturn ? '!text-danger font-semibold' : undefined}>{money(row.lineTotal)}</td>{canReadSalesPerson && <td><select className="f-input min-w-35" value={row.salesPerson || ''} onChange={(e) => { updateItem(index, 'salesPerson', e.target.value); /* the row's pick shows at the top too (user, 21-10-2026) */ if (e.target.value) setSalesPerson(e.target.value); }}><option value="">Select...</option>{salesPeople.map((person) => <option key={person.value} value={person.value}>{person.label}</option>)}</select></td>}<td onMouseEnter={() => row.image && setPreviewImage({ src: row.image, alt: row.name, hover: true })} onMouseLeave={() => setPreviewImage((p) => (p && p.hover ? null : p))}><ProductImage src={row.image} alt={row.name} size={56} onOpen={() => { setSelectedProduct(row); setPreviewImage({ src: row.image, alt: row.name, hover: false }); }} /></td><td><button type="button" className="act-btn bg-danger" onClick={(e) => { e.stopPropagation(); const nextItems = items.filter((_, itemIndex) => itemIndex !== index); setItems(nextItems); if (row.isReturn && !nextItems.some((r) => r.isReturn) && !exchangeReturnId) { setExchangeInvoiceId(''); setExchangeParentNo(''); setExchangeScanMode('return'); } setActiveRow((a) => (a === null || a === index ? null : a > index ? a - 1 : a)); if (selectedProduct?.itemId === row.itemId) setSelectedProduct(null); }}><Icon name="x" size={12} /></button></td></tr>)}</tbody></table></div>
      
//       <div className="border-t border-line px-4 pt-2">{/* TWO SIDES: the bill totals and the discount / shipping boxes on the LEFT, loyalty on the RIGHT */}<div className="flex flex-col gap-4 md:flex-row md:items-start"><div className="min-w-0 flex-1"><div className="grid grid-cols-2 gap-2 text-[13px] md:grid-cols-6"><div><div className="text-cell">Qty</div><div>{qty}{rows.length > 0 && <span className="ml-2 text-[12px] text-inkmuted">(Pcs {qtyPc} · Mtrs {qtyMtr})</span>}</div></div><div><div className="text-cell">Bill Value</div><div>{money(rows.reduce((sum, row) => sum + (row.isReturn ? -1 : 1) * Number(row.rsp || 0) * Number(row.qty || 0), 0))}</div></div><div><div className="text-cell">Total Discount</div><div>{money(rows.reduce((sum, row) => sum + row.discountAmount, 0))}</div></div><div><div className="text-cell">Sub Total</div><div>{money(billValue)}</div></div>
      
      
//       {/* sagar */}
//       {/* <div><div className="text-cell">Tax</div><div>{money(tax)}</div></div> */}
      
//       {/* new code without tax add on top of bill value */}
//       <div><div className="text-cell">Taxable Amt</div><div>{money(taxableAmount)}</div><div className="text-[11px] text-danger">Tax: {money(tax)} (inclusive)</div></div>
      
//       <div><div className="text-cell">Net Amount</div><div className="font-bold text-danger">{money(netAmount)}</div></div></div><div className="mt-2 grid grid-cols-2 gap-2 text-[13px] md:grid-cols-6">{canDiscount && (<><div><div className="text-cell">Line Wise Discount %</div><input className="f-input disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="number" min="0" max="100" step="0.01" disabled={discountLocked} title={discountLocked ? 'Discount requires an authorized role' : undefined} value={lineDiscPct} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => applyLineDiscountPct(e.target.value)} /></div><div><div className="text-cell">Line Wise Discount Amt</div><input className="f-input disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="number" min="0" step="0.01" disabled={discountLocked} title={discountLocked ? 'Discount requires an authorized role' : undefined} value={lineDiscAmt} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => applyLineDiscountAmt(e.target.value)} /></div></>)}<div className="flex flex-col justify-center"><div className="flex items-center gap-2"><span className="text-cell">Shipping</span><button type="button" className="font-semibold text-brand underline" onClick={() => { setShippingDialogError(''); setShippingDraft({ ...shippingDetails, amountInput: shippingDetails.amountInput !== undefined ? shippingDetails.amountInput : (shippingDetails.amount ? String(shippingDetails.amount) : '') }); setShowShipping(true); }}>( + ) ₹{Number(shipping || 0).toFixed(2)}</button></div>{computedShipping.enabled && computedShipping.totalAmount > 0 && <div className="text-[11px] text-inkmuted">{providerDisplayLabel(computedShipping)}: Base ₹{computedShipping.taxableAmount.toFixed(2)} + GST ₹{computedShipping.totalGst.toFixed(2)}</div>}</div></div></div><div className="shrink-0 md:w-[420px]">{/* LOYALTY, on the right-hand side of the footer, beside the bill
//               totals rather than in a row beneath them.

//               Renders only where loyalty is switched on for the business, so a
//               till that has never configured it looks exactly as it did. */}
//           {loyalty && canReadCustomer && (
//             <div className="text-[12.5px] md:text-right">
//               {customer === 'walkin' ? (
//                 /* Nobody to credit. Said plainly rather than hidden, so the
//                    cashier knows the points are there to be had if they name
//                    the customer before taking the money. */
//                 <span className="text-inkmuted">Select a customer to earn or redeem points.</span>
//               ) : !loyaltyEligible ? (
//                 <div className="inline-flex items-center gap-1.5 rounded-md border border-[#f8cfcc] bg-[#fdeeed] px-2.5 py-1 text-[12px] font-semibold text-[#c5302a]">
//                   <Icon name="x" size={13} stroke={2.2} />
//                   <span>{loyalty.reason || 'Loyalty Points Not Applicable for This Customer Type'}</span>
//                 </div>
//               ) : (
//                 <>
//                   <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-0.5">
//                     <span className="text-inkmuted">
//                       {loyalty.name} - Balance: <b className="text-ink">{loyalty.balance} pts</b>
//                       {Number(loyalty.balanceValue || 0) > 0 && ' (' + money(loyalty.balanceValue) + ')'}
//                     </span>
//                     {/* available now vs pending - under "Redeem From Next
//                         Day" today's earnings sit out of the redeemable figure
//                         until the business's next day */}
//                     {loyalty.redeemablePoints != null && Number(loyalty.redeemablePoints) !== Number(loyalty.balance) && (
//                       <span className="text-inkmuted">
//                         Redeemable: <b className="text-ink">{loyalty.redeemablePoints} pts</b>
//                       </span>
//                     )}
//                     {Number(loyalty.todayLockedPoints || 0) > 0 && (
//                       <span className="text-warnyellow">
//                         {loyalty.todayLockedPoints} pts pending - available from tomorrow
//                       </span>
//                     )}
//                     {earnPreview > 0 && (
//                       <span className="text-okgreen">Earns {earnPreview} pts on this bill</span>
//                     )}
//                     {/* the sum spelled out, so the closing figure can be
//                         checked rather than taken on trust */}
//                     <span className="text-inkmuted">
//                       After bill: {loyalty.balance}
//                       {redeemPoints > 0 && ' - ' + redeemPoints}
//                       {earnPreview > 0 && ' + ' + earnPreview}
//                       {' = '}<b className="text-ink">{balanceAfterBill} pts</b>
//                     </span>
//                   </div>

//                   <div className="mt-1 flex flex-wrap items-center justify-end gap-2">
//                     {maxRedeem > 0 ? (
//                       <>
//                         <span className="text-cell">Redeem Pts</span>
//                         <input
//                           className="f-input h-7 w-20 py-0 text-center"
//                           type="number"
//                           min="0"
//                           max={maxRedeem}
//                           value={redeemPoints || ''}
//                           onWheel={(e) => e.currentTarget.blur()}
//                           /* clamped here as well as with max=, which only
//                              limits the spinner - typing or pasting walks
//                              straight past it */
//                           onChange={(e) => {
//                             const v = Math.floor(Number(e.target.value) || 0);
//                             setRedeemPoints(Math.min(maxRedeem, Math.max(0, v)));
//                           }}
//                         />
//                         {redeemAmount > 0 && (
//                           <span className="font-semibold text-okgreen">- {money(redeemAmount)}</span>
//                         )}
//                         <span className="text-inkmuted">(max {maxRedeem})</span>
//                         <button
//                           type="button"
//                           className="btn h-7 px-2 text-[12px]"
//                           onClick={() => setRedeemPoints(maxRedeem)}
//                         >
//                           Use all
//                         </button>
//                       </>
//                     ) : (
//                       <span className="text-inkmuted">{loyalty.reason || 'Nothing to redeem on this bill.'}</span>
//                     )}
//                   </div>
//                 </>
//               )}
//             </div>
//           )}</div></div></div>
//       <div className="mt-2 flex flex-wrap items-center gap-3 bg-[#eef1f7] px-4 py-3"><button type="button" className="btn bg-[#17a2b8] text-white disabled:opacity-50" disabled={holding} onClick={holdBill}><Icon name="register" size={14} /> {holding ? 'Holding...' : 'Hold'}</button><button type="button" className="btn bg-[#6b7280] text-white disabled:opacity-50" disabled={!holds.length} onClick={() => setShowHolds(true)}><Icon name="register" size={14} /> Held ({holds.length})</button><button type="button" className="btn bg-[#2563a9] text-white" onClick={openPay}><Icon name="register" size={14} /> Multiple Pay</button><span className="text-[15px] font-bold">{payableAfterPoints < 0 ? 'Refund Due: ' : 'Total Payable: '}<span className={payableAfterPoints < 0 ? 'text-danger' : 'text-okgreen'}>{money(payableAfterPoints < 0 ? Math.abs(payableAfterPoints) : payableAfterPoints)}</span>{redeemAmount > 0 && <span className="ml-2 text-[12px] font-normal text-inkmuted">(net {money(netAmount)} - loyalty {money(redeemAmount)})</span>}</span><button type="button" className="btn bg-[#f2a19b] text-white" onClick={clearTill}><Icon name="x" size={14} /> Clear Screen</button><span className="flex-1" /><button type="button" className="btn btn-primary" onClick={() => router.push('/admin/transaction/sell/pos')}>Recent Transactions</button></div>
//       {showMultiplePay && <MultiplePayDialog totalItems={qty} /* WHAT IS LEFT TO COLLECT, not the value of the goods. Redeemed points are a payment the server adds on top of whatever is taken here (see app/api/sell-pos/route.js), so handing this the full figure would have the cashier collect 1000 in cash on a 1000 bill already part-settled by 300 points - and the customer would pay 1300. */ totalPayable={payableAfterPoints} productPayable={roundRupee(billValue)} billingType={payMode} showShipmentControls shipmentDetails={shippingDetails} onShipmentChange={setShippingDetails} isInterstate={isInterstate} initialPayments={editId ? (editMeta?.payments || []) : []} initialSellNote={editId ? (editMeta?.sellNote || '') : ''} initialStaffNote={editId ? (editMeta?.staffNote || '') : ''} initialSalesChannel={editId ? (editMeta?.salesChannel || '') : ''} onClose={() => setShowMultiplePay(false)} onSubmit={submitPayment} saving={submitting} />}

//       {showReturnModal && editId && (
//         <PosInvoiceReturnModal
//           invoiceId={editId}
//           business={business}
//           location={location}
//           finYear={finYear}
//           initialBarcode={activeRow !== null ? (items[activeRow]?.barcodeNo || items[activeRow]?.barcode || '') : ''}
//           startAsExchange={returnModalExchangeHint}
//           onClose={() => setShowReturnModal(false)}
//           onReturnCompleted={(result) => {
//             reloadEditMeta(editId);
//             setMsg(`Return processed: Credit Note ${result.invoiceNo} (${money(result.refundAmount)}). Stock restored.`);
//           }}
//           onStartExchange={({ invoice, selectedLines, reason }) => {
//             setShowReturnModal(false);
//             setEditMeta(null);
//             setIsExchange(true);
//             setExchangeInvoiceId(invoice._id);
//             setExchangeParentNo(invoice.invoiceNo || '');
//             setExchangeReturnId('');
//             setExchangeReturnNo('');
//             setExchangeReason(reason || 'Exchange');
//             setSaleDate(todayYmd());
//             const nextReturnItems = selectedLines.map((l) => ({
//               itemId: l.itemId || l.barcodeNo,
//               barcodeNo: l.barcodeNo,
//               barcode: l.barcodeNo,
//               code: l.itemCode || '',
//               itemCode: l.itemCode || '',
//               name: l.itemName || l.description || l.itemCode || '',
//               itemName: l.itemName || '',
//               description: l.description || l.itemName || '',
//               hsn: l.hsn || '',
//               gst: Number(l.gst || 0),
//               uom: l.uom || '',
//               uomType: l.uomType || '',
//               qty: Number(l.returnQty),
//               closing: Number(l.availableQty ?? l.soldQty ?? l.returnQty),
//               rsp: Number(l.rsp ?? l.rate ?? 0),
//               rate: Number(l.rate ?? l.rsp ?? 0),
//               discountPct: Number(l.discountPct || 0),
//               discountAmt: l.discountAmt || '',
//               salesPerson: canReadSalesPerson ? (l.salesPerson || salesPerson || '') : '',
//               image: l.image || '',
//               isReturn: true,
//             }));
//             scannedRef.current = [];
//             setItems(nextReturnItems);
//             setActiveRow(null);
//             setSelectedProduct(nextReturnItems[0] || null);
//             const qs = new URLSearchParams({
//               business: business || '',
//               location: location || '',
//               finYear: finYear || '',
//             });
//             router.replace(`/admin/pos/add?${qs}`);
//             setMsg(`Exchange started for ${invoice.invoiceNo}. Scan new replacement products and submit payment to save the new exchange invoice.`);
//             scanRef.current?.focus();
//           }}
//         />
//       )}

//       {/* Add Shipping Charge. Save commits the draft onto the bill; closing or
//           clicking the backdrop leaves the previous charge untouched. */}
//       {/* Which past sale is this piece coming back from? Opened by scanning in
//           exchange mode; picking a row runs the return scan against that sale. */}
//       {exchangePick && (
//         <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/40 p-4 pt-20" onClick={() => setExchangePick(null)}>
//           <div className="w-full max-w-3xl rounded-lg bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
//             <div className="flex items-center justify-between border-b border-line px-4 py-3">
//               <h2 className="text-[15px] font-semibold">Recent sales of {exchangePick.code}</h2>
//               <button type="button" aria-label="Close" className="flex h-7 w-7 items-center justify-center rounded-full bg-danger text-white" onClick={() => setExchangePick(null)}><Icon name="x" size={14} /></button>
//             </div>
//             <div className="max-h-[60vh] overflow-y-auto p-4">
//               <table className="dt">
//                 <thead><tr>{['', 'Invoice No', 'Date', 'Customer', 'Item', 'Sold / Open', 'Amount'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
//                 <tbody>
//                   {exchangePick.rows.map((row) => {
//                     const returnedFull = Number(row.availableQty ?? 1) <= 0.0005;
//                     return (
//                     <tr key={row._id} className={returnedFull ? 'opacity-60' : undefined}>
//                       <td>
//                         <button type="button" className="btn btn-primary px-2 py-1 disabled:opacity-50" disabled={exchangeBusy || returnedFull} onClick={() => takeExchangePick(row)}>
//                           {returnedFull ? 'Returned' : exchangeBusy ? 'Working...' : 'Select'}
//                         </button>
//                       </td>
//                       <td className="font-semibold">{row.invoiceNo || '-'}</td>
//                       <td>{row.date ? new Date(row.date).toLocaleDateString('en-GB') : '-'}</td>
//                       <td>{row.customerName}</td>
//                       <td>{row.itemName || row.itemCode || '-'}</td>
//                       <td>{row.soldQty ?? row.qty} / {row.availableQty ?? row.qty}</td>
//                       <td>{money(row.netAmount)}</td>
//                     </tr>
//                     );
//                   })}
//                 </tbody>
//               </table>
//             </div>
//           </div>
//         </div>
//       )}

//       {showHolds && (
//         <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/40 p-4 pt-20" onClick={() => setShowHolds(false)}>
//           <div className="w-full max-w-3xl rounded-lg bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
//             <div className="flex items-center justify-between border-b border-line px-4 py-3">
//               <h2 className="text-[15px] font-semibold">Held Bills</h2>
//               <button type="button" aria-label="Close" className="flex h-7 w-7 items-center justify-center rounded-full bg-danger text-white" onClick={() => setShowHolds(false)}><Icon name="x" size={14} /></button>
//             </div>
//             <div className="max-h-[60vh] overflow-y-auto p-4">
//               <table className="dt">
//                 <thead><tr>{['Held At', 'Customer', 'Items', 'Amount', 'Held By', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
//                 <tbody>
//                   {holds.length === 0
//                     ? <tr><td colSpan="6" className="dt-empty">No held bills</td></tr>
//                     : holds.map((h) => (
//                       <tr key={h._id}>
//                         <td>{h.holdNo}</td>
//                         <td>{h.customerName || 'Walk-in Customer'}</td>
//                         <td>{h.totalQty}</td>
//                         <td>{money(h.totalAmount)}</td>
//                         <td>{h.createdBy}</td>
//                         <td>
//                           <button type="button" className="btn btn-primary px-2 py-1" onClick={() => resumeHold(h._id)}>Resume</button>
//                           <button type="button" className="act-btn ml-2 bg-danger" title="Discard" onClick={() => discardHold(h._id)}><Icon name="x" size={12} /></button>
//                         </td>
//                       </tr>
//                     ))}
//                 </tbody>
//               </table>
//             </div>
//           </div>
//         </div>
//       )}

//       {showShipping && (
//         <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/40 p-4 pt-24" onClick={() => setShowShipping(false)}>
//           <div className="w-full max-w-2xl rounded-lg bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
//             <div className="flex items-center justify-between border-b border-line px-4 py-3">
//               <h2 className="text-[15px] font-semibold">Add Shipment Charges</h2>
//               <button type="button" aria-label="Close" className="flex h-7 w-7 items-center justify-center rounded-full bg-danger text-white" onClick={() => setShowShipping(false)}><Icon name="x" size={14} /></button>
//             </div>
//             <div className="space-y-3 p-4">
//               <PosShipmentControls
//                 value={shippingDraft}
//                 onChange={(next) => { setShippingDialogError(''); setShippingDraft(next); }}
//                 isInterstate={isInterstate}
//               />
//               {shippingDialogError && (
//                 <div className="text-[12px] font-medium text-danger">{shippingDialogError}</div>
//               )}
//               <div className="flex justify-end gap-2">
//                 <button type="button" className="btn" onClick={() => setShowShipping(false)}>Cancel</button>
//                 <button
//                   type="button"
//                   className="btn btn-primary"
//                   onClick={() => {
//                     const check = validateShipmentInput(shippingDraft);
//                     if (!check.ok) { setShippingDialogError(check.error); return; }
//                     setShippingDetails({ ...shippingDraft, legacyAmount: 0 });
//                     setShowShipping(false);
//                   }}
//                 >
//                   Save
//                 </button>
//               </div>
//             </div>
//           </div>
//         </div>
//       )}
//       {showCustomerForm && canCreateCustomer && (
//         <CustomerForm
//           values={customerForm}
//           setValues={setCustomerForm}
//           typeOptions={customerTypes}
//           typeLocked={false}
//           onClose={closeCustomerForm}
//           onSave={saveCustomer}
//           saving={savingCustomer}
//           error={customerFormError}
//           existingMatches={existingCustomerMatches}
//           onUseExisting={useExistingCustomer}
//         />
//       )}
//     </div>
//   );
// }







'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Icon from '@/components/Icon';
import Field from '@/components/Field';
import MultiSelect from '@/components/MultiSelect';
import ProductImage, { FallbackImg } from '@/components/ProductImage';
import { useScanner, useBarcodeLookup, useScanSound } from '@/components/useScanner';
import { useOptions } from '@/components/useOptions';
import { useScope } from '@/components/ScopeContext';
import MultiplePayDialog from '@/components/MultiplePayDialog';
import PosShipmentControls from '@/components/PosShipmentControls';
import PosInvoiceReturnModal from '@/components/PosInvoiceReturnModal';
import SupplierImportPanel from '@/components/SupplierImportPanel';
import { uomTypeOf, posQtyConfig, stepPosQty, fallbackPosQty, roundStepQty } from '@/lib/barcodeUnits';
import { round2, roundRupee } from '@/lib/posRounding';
import {
  DEFAULT_SHIPMENT_DETAILS,
  computeShipmentTotals,
  isInterstatePosSupply,
  isShipmentEnabled,
  providerDisplayLabel,
  validateShipmentInput,
} from '@/lib/posShipping';

const PAYMENT_MODES = ['Cash', 'Credit', 'Export', 'COD'];
/* Kept in step with the same list in components/MultiplePayDialog.jsx,
   which is the one the dialog actually renders. */
const MULTI_PAYMENT_METHODS = ['Cash', 'UPI/Card', 'Bank Deposit'];
const CUSTOMER_DEFAULTS = {
  typeId: '', businessType: 'Un-Registered', gstNo: '', businessName: '', shortName: '',
  prefix: 'Mrs.', firstName: '', middleName: '', lastName: '', dob: '', gender: 'Female',
  billingAddressLine1: '', billingAddressLine2: '',
  /* the counter is in Bangalore, so that is the city nearly every walk-in customer gets.
     Stored exactly as /api/cities returns it - the picker's value IS the city name,
     and the list also holds 'Bangalore Urban' and 'Bangalore Rural', so the spelling has
     to match the plain one or the box would open blank. State and Country stay empty,
     exactly as they do when the city is picked by hand: only the Zip box fills those. */
  billingCity: 'Bangalore', billingState: '',
  billingCountry: '', billingDistrict: '', billingTaluk: '', billingZipCode: '',
  billingMobile: '', billingAlternateContactNumber: '', billingLandline: '', billingFax: '',
  billingEmail: '', billingEmail2: '', billingWebsiteUrl: '',
  additionalDetails: '',
};
/* A title that states the customer's gender fills the Gender box for the
   operator. Only the three that actually carry one are mapped: Dr., Prof.,
   CA, Sr., Fr. and M/s. say nothing about gender (M/s. is a firm), so
   choosing one of those leaves whatever the operator has already picked. */
const GENDER_FOR_PREFIX = { 'Mr.': 'Male', 'Mrs.': 'Female', 'Ms.': 'Female' };

/* The counter sells to walk-in shoppers far more often than to another
   branch, so the Type box opens on Retail rather than on whichever type
   happens to have been created first. Matched on the label because the ids
   are per business; falls back to the old behaviour when no type is named
   Retail. */
const retailFirst = (types) => (
  /* the stored "RETAIL" customer type displays as "E-COMM" (see
     lib/contactTypeLabels.js) - match either spelling so the Type box still
     opens on it */
  (types.find((t) => /^\s*(retail|e-comm)\s*$/i.test(String(t.label || ''))) || types[0] || {}).value || ''
);

const money = (value) => {
  const n = round2(value);
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
};
/* GST is a PERCENTAGE, not money, so it keeps a real fraction (2.5) and
   loses only a pointless one (5, not 5.00) */
const gstPct = (value) => String(Math.round(Number(value || 0) * 100) / 100);
/* PCS or MTR for a bill line: its own uomType when the scan stored one,
   otherwise read off the free-text UOM by uomTypeOf() */
const unitLabel = (row) => {
  const stored = String(row.uomType || '').trim().toUpperCase();
  const kind = stored === 'PC' || stored === 'MTR' ? stored : uomTypeOf(row.uom);
  return kind === 'MTR' ? 'MTR' : 'PCS';
};
const customerLabel = (customer) => {
  const business = String(customer.businessName || '').trim();
  const person = [customer.firstName, customer.middleName, customer.lastName]
    .filter(Boolean).join(' ').trim();
  const repeat = business && person.toLowerCase() === business.toLowerCase();
  const baseName = [business, repeat ? '' : person].filter(Boolean).join(' ').trim() || 'Unnamed Customer';
  const nameWithCode = customer.contactId ? `${baseName} (${customer.contactId})` : baseName;
  return [nameWithCode, customer.billingMobile].filter(Boolean).join(' - ');
};

/* The read-only CustomerInfoPanel that used to live here has been replaced by
   components/CustomerProfilePanel.jsx, which shows the same master fields on
   its Details tab and adds the purchase and return history the counter
   actually asks for. */

/* Till calculator - the keypad popover the deployed POS has in its top bar.

   Deliberately NOT eval(). The display is operator-typed text, and eval would
   execute whatever ends up in it; this walks the tokens instead, so the worst a
   malformed entry can do is show "Error". Two passes give * and / precedence
   over + and -, which a plain left-to-right fold would get wrong (2+3*4=14,
   not 20). */
function calcEvaluate(expr) {
  const tokens = String(expr).match(/(\d+\.?\d*|[+\-*/])/g);
  if (!tokens || !tokens.length) return '';

  const pass1 = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (t === '*' || t === '/') {
      const left = Number(pass1.pop());
      const right = Number(tokens[i + 1]);
      i += 1;
      pass1.push(t === '*' ? left * right : right === 0 ? NaN : left / right);
    } else {
      pass1.push(t);
    }
  }

  let acc = Number(pass1[0]);
  for (let i = 1; i < pass1.length; i += 2) {
    const n = Number(pass1[i + 1]);
    acc = pass1[i] === '+' ? acc + n : acc - n;
  }
  if (!Number.isFinite(acc)) return 'Error';
  return String(Math.round(acc * 1e6) / 1e6);
}

const CALC_KEYS = [
  ['C', '%', 'back', '/'],
  ['7', '8', '9', '*'],
  ['4', '5', '6', '-'],
  ['1', '2', '3', '+'],
  ['0', '.', '='],
];

function Calculator({ onClose }) {
  const [expr, setExpr] = useState('');

  function press(key) {
    if (key === 'C') { setExpr(''); return; }
    if (key === 'back') { setExpr((e) => e.slice(0, -1)); return; }
    if (key === '=') { setExpr((e) => calcEvaluate(e)); return; }
    /* % reads as "of a hundred" on a till - 12% becomes 0.12 - rather than as
       a remainder operator, which is what a cashier reaching for it means. */
    if (key === '%') { setExpr((e) => (e ? String(Number(calcEvaluate(e)) / 100) : e)); return; }
    setExpr((e) => e + key);
  }

  const keyClass = (key) => {
    if (key === 'C') return 'bg-danger text-white';
    if (key === '=') return 'col-span-2 bg-okgreen text-white';
    if (['/', '*', '-', '+', '%', 'back'].includes(key)) return 'bg-[#6b7280] text-white';
    return 'bg-pillgrey text-ink';
  };

  return (
    <div className="absolute left-0 top-full z-[70] mt-1 w-64 rounded-lg border border-line bg-white p-3 shadow-pop" onClick={(e) => e.stopPropagation()}>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[13px] font-semibold">Calculator</span>
        <button type="button" aria-label="Close" onClick={onClose}><Icon name="x" size={14} /></button>
      </div>
      <input
        className="f-input mb-2 text-right text-[15px]"
        value={expr}
        onChange={(e) => setExpr(e.target.value.replace(/[^0-9.+\-*/]/g, ''))}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); press('='); } }}
      />
      <div className="grid grid-cols-4 gap-1.5">
        {CALC_KEYS.flat().map((key) => (
          <button
            key={key}
            type="button"
            className={'h-9 rounded text-[14px] font-semibold ' + keyClass(key)}
            onClick={() => press(key)}
          >
            {key === 'back' ? '⌫' : key}
          </button>
        ))}
      </div>
    </div>
  );
}

/* The rest of the billing block, in the order the Customers page shows it.
   City, Zip and Mobile are rendered separately above because they are not
   plain text boxes - City is the searchable picker and Zip auto-fills the
   address fields. */
/* State, Country, District, Taluk and Fax are deliberately NOT here: the
   counter does not type them, so the boxes only lengthened the dialog. Nor is
   Landline, for the same reason.

   They are hidden, not removed. Each one stays in CUSTOMER_DEFAULTS and is
   still submitted, and the Zip Code box still fills state / country /
   district / taluk from the pincode exactly as before - it just does it out
   of sight now. The full Customer master screen still shows all of them, so
   nothing is lost from a record created here. */
const BILLING_ROWS = [
  ['billingAddressLine1', 'Address Line 1'],
  ['billingAddressLine2', 'Address Line 2'],
  ['billingAlternateContactNumber', 'Alternate Contact'],
  ['billingEmail', 'Email'],
  ['billingEmail2', 'Email 2'],
  ['billingWebsiteUrl', 'Website URL'],
];

/* Names for the boxes the import can fill, used by the Excel preview table so
   it can say "City" rather than "billingCity". Only the keys the panel is able
   to produce need an entry. */
const IMPORT_LABELS = {
  gstNo: 'GST No', businessName: 'Business Name', shortName: 'Short Name',
  businessType: 'Business Type', firstName: 'Name',
  billingAddressLine1: 'Address Line 1', billingAddressLine2: 'Address Line 2',
  billingCity: 'City', billingDistrict: 'District', billingState: 'State',
  billingTaluk: 'Taluk', billingZipCode: 'Pin Code', billingCountry: 'Country',
  billingMobile: 'Mobile', billingAlternateContactNumber: 'Alternate Contact',
  billingLandline: 'Landline', billingFax: 'Fax',
  billingEmail: 'Email', billingEmail2: 'Email 2', billingWebsiteUrl: 'Website URL',
};

/* The panel is written against the SUPPLIER form, which has boxes this dialog
   does not, so what it hands back is translated before it is applied.

   Two things have to happen, and both are about not writing a value the form
   cannot show:

   1. UNKNOWN KEYS ARE DROPPED. The panel fills pan, gstRegDate, gstType and
      half a dozen other GST fields that only the supplier master holds. The
      server would drop them anyway - QUICK_FIELDS in app/api/customer/route.js
      is a whitelist - but leaving them in the form's state means the dialog is
      carrying values it never shows and cannot save, which is how a field
      quietly goes missing later.

   2. BUSINESS TYPE IS RE-READ. The panel maps the portal's Constitution of
      Business to the supplier dropdown's options - Proprietorship, LLP,
      Private Limited and so on. THIS dialog offers two, Registered and
      Un-Registered, so any of those would leave a required select showing
      blank. A pasted GST result means the customer is registered by
      definition, so that is what it is set to; without a GSTIN the operator's
      own choice is left alone.

   Everything else passes through untouched - the billing block lines up key
   for key, including the four boxes this dialog hides but still submits. */
const translateImport = (patch, blank) => {
  const out = {};
  Object.entries(patch).forEach(([key, value]) => {
    if (!(key in blank)) return;
    out[key] = value;
  });
  if (out.businessType !== undefined) {
    delete out.businessType;
  }
  if (String(patch.gstNo || '').trim()) out.businessType = 'Registered';
  return out;
};

function CustomerForm({
  values, setValues, typeOptions, typeLocked = false, onClose, onSave, saving,
  error = '', existingMatches = [], onUseExisting,
}) {
  const set = (key, value) => setValues((current) => ({ ...current, [key]: value }));
  const text = (key, label, required) => (
    <label className="f-label" key={key}>{label}
      <input className="f-input" value={values[key] || ''} required={required}
        onChange={(e) => set(key, e.target.value)} />
    </label>
  );

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/40 p-4">
      <form className="my-4 w-full max-w-4xl rounded bg-white p-4 shadow-xl" onSubmit={onSave}>
        <div className="mb-3 flex items-center justify-between border-b border-line pb-2">
          <h2 className="text-[15px] font-semibold">Add Customer</h2>
          <button type="button" aria-label="Close" onClick={onClose}><Icon name="x" size={18} /></button>
        </div>

        {error && (
          <div className="flash flash-err mb-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{error}</span>
              {existingMatches.length === 1 && onUseExisting && (
                <button
                  type="button"
                  className="btn btn-primary h-7 px-2.5 text-[12px]"
                  onClick={() => onUseExisting(existingMatches[0])}
                >
                  Use Existing ({customerLabel(existingMatches[0])})
                </button>
              )}
            </div>
            {existingMatches.length > 1 && onUseExisting && (
              <div className="max-h-40 overflow-y-auto rounded border border-red-200 bg-white p-2 text-[12px] text-ink">
                {existingMatches.map((m) => (
                  <div key={m._id} className="flex items-center justify-between gap-2 border-b border-line py-1 last:border-b-0">
                    <span className="truncate">
                      <b>{customerLabel(m)}</b>
                      {(m.sourceBusinessName || m.sourceLocationName) && (
                        <span className="ml-1.5 text-inkmuted">
                          ({[m.sourceBusinessName, m.sourceLocationName].filter(Boolean).join(' / ')})
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      className="btn btn-primary h-6 shrink-0 px-2 text-[11px]"
                      onClick={() => onUseExisting(m)}
                    >
                      Select
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SAME PANEL AS THE SUPPLIER FORM, not a copy of it - one GST parser
            and one Excel reader, so a fix to either reaches both screens.

            Every control inside it is type="button", which matters here in a
            way it does not on the supplier page: this dialog IS a form, and a
            bare button would submit the customer instead of opening the
            importer. Its own modals sit at z-[80], above this dialog's
            z-[60], so the paste box is not trapped behind it. */}
        <SupplierImportPanel
          subject="Customer"
          data={values}
          labels={IMPORT_LABELS}
          onApply={(patch) => setValues((current) => ({
            ...current,
            ...translateImport(patch, CUSTOMER_DEFAULTS),
          }))}
        />

        <div className="grid grid-cols-1 gap-x-4 gap-y-2 md:grid-cols-4">
          <label className="f-label">Type *<select className="f-input" value={values.typeId} onChange={(e) => set('typeId', e.target.value)} required disabled={typeLocked}>
            <option value="">Select...</option>{typeOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select></label>
          <label className="f-label">Business Type *<select className="f-input" value={values.businessType} onChange={(e) => set('businessType', e.target.value)} required>
            <option>Registered</option><option>Un-Registered</option>
          </select></label>
          {/* GST NO and BUSINESS NAME belong to a REGISTERED customer, so they
              are shown only when Business Type says so. An un-registered
              walk-in has neither, and two boxes that can never be filled are
              two boxes in the way of a sale.

              Their values are NOT cleared here. Switching the dropdown is one
              click and easily a mis-click, and wiping an imported GSTIN and
              business name on the way past would mean pasting the portal
              result again; flipping back to Registered brings them straight
              back. What must not happen is SAVING them against a customer
              marked un-registered, and that is handled once at the point of
              save - see saveCustomer. */}
          {values.businessType === 'Registered' && text('gstNo', 'GST NO (ex: 22AAAAA0000A1Z5)')}
          {values.businessType === 'Registered' && text('businessName', 'Business Name *', true)}
          {/* Short Name is hidden, not removed - it stays in CUSTOMER_DEFAULTS
              and is still submitted, and the full Customer master screen still
              shows it. Same call as State / Country / District / Taluk / Fax
              below: the counter does not type it. */}
          {/* PREFIX and GENDER describe a PERSON. A registered customer is a
              business, so both are put away when Business Type says so - and
              dropped from what is saved, see saveCustomer. */}
          {values.businessType !== 'Registered' && <label className="f-label">Prefix<select className="f-input" value={values.prefix} onChange={(e) => {
            const next = e.target.value;
            /* one setValues, not set() twice: two calls in the same handler
               would each start from the same snapshot and the second would
               drop the first. */
            setValues((current) => ({
              ...current,
              prefix: next,
              gender: GENDER_FOR_PREFIX[next] || current.gender,
            }));
          }}>
            {/* <option>Mr.</option><option>Mrs.</option><option>Ms.</option><option>Dr.</option> */}
          
            <option>Mr.</option>
    <option>Mrs.</option>
    <option>Ms.</option>
    <option>Dr.</option>
    <option>Prof.</option>
    <option>CA</option>
    <option>Sr.</option>
    <option>Fr.</option>
    <option>M/s.</option>
          </select></label>}
          {/* ONE NAME BOX, not three. The counter is told a name - "Sagar
              Kumar" - and is not in a position to decide which part of it is a
              middle name; three boxes made that guess the operator's problem
              and slowed down a dialog that opens mid-sale.

              Everything typed goes into firstName, and middleName / lastName
              stay blank. Nothing downstream has to change for that: every
              place that shows a customer's name joins the three parts with a
              space and drops the empty ones - customerLabel above, the same
              composition in the Customer master and on the invoice - so a
              whole name in the first part reads back exactly as typed.

              They are still declared in CUSTOMER_DEFAULTS and still submitted,
              blank, because the Customer master screen keeps all three boxes
              and a record saved here has to open there without gaps. */}
          {/* NAME is who an UN-REGISTERED walk-in is. A registered customer is
              identified by its business - LABH FASHIONS, not the person at the
              counter - so the box is put away and Business Name above carries
              the required star instead. Exactly one identity field is asked
              for in either state, never none and never both. */}
          {values.businessType !== 'Registered' && text('firstName', 'Name *', true)}
          <label className="f-label">{/* a business was incorporated, not born - same field */}{values.businessType === 'Registered' ? 'Date of Incorporation' : 'DOB'}<input className="f-input" type="date" value={values.dob || ''} onChange={(e) => set('dob', e.target.value)} /></label>
          {values.businessType !== 'Registered' && <label className="f-label">Gender<select className="f-input" value={values.gender || ''} onChange={(e) => set('gender', e.target.value)}>
            <option value="">--Select Gender--</option><option>Male</option><option>Female</option><option>Other</option>
          </select></label>}
        </div>

        <div className="form-section-title mt-4 border-t border-line pt-3">Billing Details</div>
        <div className="grid grid-cols-1 gap-x-4 gap-y-2 md:grid-cols-4">
          {/* City and Zip keep their own field types: City is the searchable
              picker, and Zip auto-fills city / state / country / district /
              taluk, which is why it is not just another text box. */}
          <div><Field f={{ k: 'billingCity', label: 'City', type: 'city' }} value={values.billingCity} onChange={set} /></div>
          <div><Field f={{ k: 'billingZipCode', label: 'Pin Code', type: 'zip', fill: { city: 'billingCity', state: 'billingState', country: 'billingCountry', district: 'billingDistrict', taluk: 'billingTaluk' } }} value={values.billingZipCode} onChange={set} /></div>
          {text('billingMobile', 'Mobile *', true)}
          {BILLING_ROWS.map(([key, label]) => text(key, label))}
        </div>

        {/* Same free-text notes field as the full Customer form, where it sits
            below Shipping Details. This dialog has no shipping block, so it
            goes at the end. */}
        <div className="form-section-title mt-4 border-t border-line pt-3">Additional Details</div>
        <label className="f-label block">
          <textarea className="f-input f-textarea" value={values.additionalDetails || ''}
            placeholder="Any additional details about this customer"
            onChange={(e) => set('additionalDetails', e.target.value)} />
        </label>

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={saving}><Icon name="save" size={14} /> {saving ? 'Saving...' : 'Add Customer'}</button>
        </div>
      </form>
    </div>
  );
}

export default function PosTill() {
  const { user, userReady } = useScope();
  if (!userReady || !user) return null;
  return <PosTillSession key={String(user.id)} />;
}

function PosTillSession() {
  const router = useRouter();
  const sp = useSearchParams();
  const { can, permsReady, isCompanyLocked, isLocationLocked, user } = useScope();
  /* Cashier accounts bill walk-in POS customers only: the Add Customer Type
     box is locked on the POS CUSTOMER contact type, and POST /api/customer
     refuses anything else from this role. */
  const isCashier = user?.role === 'Cashier';
  /* Cashiers always bill on today's date: lock the date picker in the UI and
     pin/enforce today's date server-side in POST/PUT /api/sell-pos. */
  const dateLocked = isCashier;
  const todayYmd = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  /* Cashiers bill at list price: the discount boxes stay VISIBLE but locked.
     POST/PUT /api/sell-pos reject discount values from this role server-side
     too, so the lock is presentation, not the enforcement. */
  const discountLocked = isCashier;
  /* Admin and above get BOTH discount boxes - Disc % and Disc Amt are two
     ways of saying one thing and calculate each other (decimals to 2dp).
     Cashiers get neither the columns nor the line-wise boxes; POST/PUT
     reject discount values for the role server-side regardless. */
  const canDiscount = !discountLocked;
  const canReadSalesPerson = permsReady && can('/admin/staff-management/staff/salesperson', 'read');
  /* Cashiers bill walk-in customers, so the customer picker and the Add
     Customer dialog are part of the till for them even when the role has no
     Customer-master permission - POST /api/customer still pins their type
     to POS CUSTOMER server-side. */
  const canReadCustomer = permsReady && (
    isCashier
    || can('/admin/contact/customer', 'read')
    || can('/admin/transaction/sell/pos', 'read')
    || can('/admin/transaction/sell/pos', 'create')
  );
  const canCreateCustomer = canReadCustomer && can('/admin/contact/customer', 'create');
  const canReadMasterStockReport = permsReady && can('/admin/report/master-stock-report', 'read');
  const canAdjustStock = permsReady && can('/admin/transaction/sell/pos', 'adjustStock');
  const canPosReturn = permsReady && can('/admin/transaction/sell/pos-return', 'create');
  const initialBusiness = sp.get('business') || '';
  const initialLocation = sp.get('location') || '';
  const finYear = sp.get('finYear') || '2026-2027';
  const exchangeReturnParam = sp.get('exchangeReturn') || '';
  /* ?invoice=<id> opens the till in EDIT mode for an existing POS bill -
     the list page's Edit action links here. Loaded once below; saving goes
     to PUT /api/sell-pos/<id> instead of creating a new invoice. */
  const editId = sp.get('invoice') || '';
  const [business, setBusiness] = useState(initialBusiness);
  const [businesses, setBusinesses] = useState([]);
  const [now, setNow] = useState(null);
  const [saleDate, setSaleDate] = useState('');
  const [locations, setLocations] = useState([]);
  const [location, setLocation] = useState(initialLocation);
  const [counters, setCounters] = useState([]);
  const [counter, setCounter] = useState('');
  /* Staff Management -> Sales Persons, via /api/options?ref=salesperson.
     Fetched ONLY when the role holds Sales Person read permission. */
  const { options: salesPeople } = useOptions(
    'salesperson',
    '',
    canReadSalesPerson && Boolean(business),
    { business, location },
  );

  const [salesPerson, setSalesPerson] = useState('');
  const [payMode, setPayMode] = useState('Cash');
  const [customerOptions, setCustomerOptions] = useState([{ value: 'walkin', label: 'Walk-in Customer' }]);
  const [customer, setCustomer] = useState('walkin');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerTypes, setCustomerTypes] = useState([]);
  /* The POS CUSTOMER contact type, matched on its label the same way the
     backend matches the stored name. Exact "POS CUSTOMER" wins over any
     other type that merely starts with POS. */
  const posCustomerType = useMemo(() => {
    const exact = customerTypes.find((o) => /^\s*pos\s*customer\s*$/i.test(String(o.label || '')));
    return exact || customerTypes.find((o) => /^\s*pos\b/i.test(String(o.label || ''))) || null;
  }, [customerTypes]);
  const posTypeId = posCustomerType?.value || '';
  const [showCustomerForm, setShowCustomerForm] = useState(false);
  const [customerForm, setCustomerForm] = useState(CUSTOMER_DEFAULTS);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [customerFormError, setCustomerFormError] = useState('');
  const [existingCustomerMatches, setExistingCustomerMatches] = useState([]);
  const [items, setItems] = useState([]);
  /* The highlighted bill line, by index. Arrow Up / Down moves THAT line up
     or down the bill - see the keyboard effect further down. Set by clicking
     a row, and to the newest line (index 0) whenever one is added. */
  const [activeRow, setActiveRow] = useState(null);
  const [itemSuggestions, setItemSuggestions] = useState([]);

  /* Line Wise Discount - the two footer boxes. Each applies ACROSS every line
     on the bill rather than storing a bill-level figure, which is what the
     "line wise" wording means: typing 10 here is the same as typing 10 into
     the Disc % column of every row.

     They are two ways of saying one thing, so setting either clears the other
     - leaving both filled would leave the operator no way to tell which one
     the lines actually took. */
  /* Shipping is entered either inside Multiple Pay or via the "Add Shipping Charge"
     dialog; held as structured GST-aware breakdown plus a dialog draft so closing
     the dialog cancels rather than half-applies. */
  const emptyShipment = () => ({ ...DEFAULT_SHIPMENT_DETAILS, amountInput: '', legacyAmount: 0 });
  const [shippingDetails, setShippingDetails] = useState(emptyShipment);
  const [shippingDraft, setShippingDraft] = useState(emptyShipment);
  const [shippingDialogError, setShippingDialogError] = useState('');
  const [showShipping, setShowShipping] = useState(false);

  const selectedBusinessDoc = businesses.find((b) => b.value === business) || null;
  const selectedLocationDoc = locations.find((l) => l.value === location) || null;
  const activeCustomerDoc = customer !== 'walkin'
    ? (selectedCustomer || customerOptions.find((o) => o.value === customer)?.customer || null)
    : null;
  const isInterstate = isInterstatePosSupply({
    sellerState: selectedLocationDoc?.state || selectedBusinessDoc?.state || '',
    sellerGstin: selectedLocationDoc?.gstin || selectedBusinessDoc?.gstin || '',
    customerState: activeCustomerDoc?.billingState || '',
    customerGstin: activeCustomerDoc?.gstNo || '',
  });
  const computedShipping = computeShipmentTotals(
    {
      ...shippingDetails,
      amount: shippingDetails.amountInput !== undefined && shippingDetails.amountInput !== ''
        ? Number(shippingDetails.amountInput)
        : shippingDetails.amount,
    },
    { isInterstate },
  );
  const shipping = isShipmentEnabled(computedShipping.enabled)
    ? computedShipping.totalAmount
    : round2(Number(shippingDetails.legacyAmount || 0));
  const [lineDiscPct, setLineDiscPct] = useState('');
  const [lineDiscAmt, setLineDiscAmt] = useState('');

  function applyLineDiscountPct(value) {
    setLineDiscPct(value);
    setLineDiscAmt('');
    const pct = Math.max(0, Math.min(100, Number(value || 0) || 0));
    /* pct mode: the percentage is the line's truth - any typed amount drops */
    setItems((rows) => rows.map((row) => ({ ...row, discountPct: pct, discountAmt: '' })));
  }

  /* An absolute amount is stored as the percentage that produces it, because
     every total on this screen is derived from discountPct (see `rows`). A
     line with no value to discount takes 0 rather than dividing by zero. */
  /* amount mode: the rupee figure is the line's truth (discountAmt) and the
     percentage is only its display equivalent - the same two fields the
     per-row boxes write, so every total derives identically. */
  function applyLineDiscountAmt(value) {
    setLineDiscAmt(value);
    setLineDiscPct('');
    const amount = Math.max(0, Number(value || 0) || 0);
    setItems((rows) => rows.map((row) => {
      const gross = Number(row.rsp || 0) * Number(row.qty || 0);
      return {
        ...row,
        discountAmt: value === '' ? '' : String(amount),
        discountPct: gross > 0 ? Math.min(100, (amount / gross) * 100) : 0,
      };
    }));
  }
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);
  const [showMultiplePay, setShowMultiplePay] = useState(false);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [cashier, setCashier] = useState('');


  /* Held bills. Parked server-side (models/PosHold.js) rather than in
     localStorage so a hold survives a refresh or a crashed browser and can be
     picked up at another till on the same counter. */
  /* Exchange mode. Ticking it reveals the Invoice No box.

     ONLY THE FIRST line added afterwards is the return - that is the piece the
     customer is handing back against the invoice, so it is flagged isReturn,
     prints red and counts against the bill. Everything scanned after it is the
     replacement and behaves like a normal sale, so the net is
     "new goods minus returned goods" - the difference the customer actually
     pays. */
  const [showCalc, setShowCalc] = useState(false);
  const [isExchange, setIsExchange] = useState(false);
  /* 'return' = scanning returned garment(s) against the parent invoice;
     'sale'   = scanning new replacement items after at least one return row */
  const [exchangeScanMode, setExchangeScanMode] = useState('return');
  /* The sale being exchanged against is CHOSEN, not typed: the operator scans
     the piece and picks which of its past sales it came from. */
  const [exchangePick, setExchangePick] = useState(null);   // { code, rows }
  const [exchangeBusy, setExchangeBusy] = useState(false);
  const scanRef = useRef(null);
  /* THE CASHIER'S OWN COUNTER (22-10-2026): set on Roles & Permissions ->
     Add User. When it is one of this location's counters it is picked for
     them and the dropdown is LOCKED on it - the cashier cannot change it
     (user, 22-10-2026). No assignment, or a location where their counter
     does not exist = the dropdown works as before. */
  const [assignedCounter, setAssignedCounter] = useState('');
  const counterChoices = counters;
  const counterLocked = Boolean(assignedCounter) && counters.some((c) => c.value === assignedCounter);
  useEffect(() => {
    if (counterLocked && counter !== assignedCounter) setCounter(assignedCounter);
  }, [counterLocked, assignedCounter, counter]);
  /* a bill save in flight - see submitPayment (user, 22-10-2026) */
  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  /* 'qty' | 'scan' | null - where the cursor should go once the row just
     added has been rendered. Cleared as soon as it has been honoured. */
  const [focusAfterAdd, setFocusAfterAdd] = useState(null);
  const [editMeta, setEditMeta] = useState(null);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnModalExchangeHint, setReturnModalExchangeHint] = useState(false);
  const [exchangeInvoiceId, setExchangeInvoiceId] = useState('');
  const [exchangeParentNo, setExchangeParentNo] = useState('');
  const [exchangeReturnId, setExchangeReturnId] = useState('');
  const [exchangeReturnNo, setExchangeReturnNo] = useState('');
  const [exchangeReason, setExchangeReason] = useState('Exchange');
  const [holds, setHolds] = useState([]);
  const [showHolds, setShowHolds] = useState(false);
  const [holding, setHolding] = useState(false);

  /* Scanner plumbing. intent SELL makes the server apply the till's rules -
     in stock, at THIS location, not already sold. */
  const beep = useScanSound();
  /* Runs after the new row is on screen - see setFocusAfterAdd above. Rows are
     newest-first, so the one just added is index 0. */
  useEffect(() => {
    if (!focusAfterAdd) return;
    if (focusAfterAdd === 'qty') document.querySelector('[data-qty-row="0"]')?.focus();
    else scanRef.current?.focus();
    setFocusAfterAdd(null);
  }, [focusAfterAdd, items]);

  /* Ticking Exchange puts the cursor in the scan box - the next thing the
     operator does is scan what is coming back. */
  useEffect(() => { if (isExchange) scanRef.current?.focus(); }, [isExchange]);

  /* A returned piece is SOLD, not in stock, so it cannot be scanned with the
     till's SELL rules - that is what produced "already sold". The return leg
     uses POS_RETURN, which requires the unit to be sold AND to have been sold
     on this very invoice. */
  const { lookup: lookupReturn } = useBarcodeLookup({
    business, location, intent: 'POS_RETURN', invoiceId: exchangeInvoiceId,
  });

  const { lookup: lookupBarcode, busy: scanBusy } = useBarcodeLookup({
    business, location, intent: 'SELL',
  });

  useEffect(() => {
    const syncClock = () => {
      const current = new Date();
      setNow(current);
      if (isCashier && !editId) setSaleDate(todayYmd());
    };
    setNow(new Date());
    if (!editId) setSaleDate(todayYmd());
    const timer = setInterval(syncClock, 30000);
    return () => clearInterval(timer);
  }, [isCashier, editId]);

  /* Things that do not depend on the chosen business. */
  useEffect(() => {
    const json = (url) => fetch(url).then((r) => r.json());
    json('/api/auth/me').then((d) => {
      setCashier(d?.user ? `${d.user.name} (Cashier)` : '');
      setAssignedCounter(d?.user?.counterId || '');
    }).catch(() => {});
    json('/api/options?ref=business').then((d) => {
      const options = d?.options || [];
      setBusinesses(options);
      if (!business) setBusiness(options.find((option) => option.isDefault)?.value || options[0]?.value || '');
    }).catch(() => {});
  }, []);

  /* Everything scoped to the chosen business.

     Held until `business` is actually set. It used to fire on the first render
     too, when business is still '' - and /api/options applies no business
     filter for an empty value, so that call came back with EVERY location in
     the database. Whichever of the two responses landed last won, which is why
     the picker showed all locations until the page was reloaded.

     `off` discards a response whose business is no longer the selected one, so
     a slow reply for the previous branch cannot overwrite the current list. */
  useEffect(() => {
    if (!business) { setLocations([]); setCustomerTypes([]); return undefined; }

    let off = false;
    const json = (url) => fetch(url, { cache: 'no-store' }).then((r) => r.json());

    json(`/api/options?ref=companylocations&business=${business}`).then((d) => {
      if (off) return;
      const options = d?.options || [];
      setLocations(options);
      if (!location && options[0]) setLocation(options[0].value);
    }).catch(() => {});

    if (canReadCustomer) {
      json(`/api/options?ref=contact-type-customer&business=${business}`)
        .then((d) => { if (!off) setCustomerTypes(d?.options || []); })
        .catch(() => {});
    } else {
      setCustomerTypes([]);
    }

    return () => { off = true; };
  }, [business, canReadCustomer]);

  /* EDIT MODE - load the stored bill into the till once. Stored items keep
     the till's own row fields (the POST spread them through), so they map
     straight back; barcodeNo/itemName/rate are the server's canonical
     spellings and are aliased onto the names the grid reads. */
  const editLoadedRef = useRef(false);
  const reloadEditMeta = useCallback(async (id) => {
    if (!id) return;
    try {
      const r = await fetch(`/api/sell-pos/${id}`, { cache: 'no-store' });
      const d = await r.json();
      if (!d?.doc) return;
      const doc = d.doc;
      setEditMeta({
        invoiceNo: doc.invoiceNo || '',
        payments: Array.isArray(doc.payments) ? doc.payments : [],
        sellNote: doc.sellNote || '',
        staffNote: doc.staffNote || '',
        salesChannel: doc.salesChannel || '',
        returns: Array.isArray(doc.returns) ? doc.returns : [],
      });
    } catch { /* ignore reload failure */ }
  }, []);

  useEffect(() => {
    if (!editId || editLoadedRef.current) return;
    editLoadedRef.current = true;
    let off = false;
    fetch(`/api/sell-pos/${editId}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (off || !d?.doc) return;
        const doc = d.doc;
        setEditMeta({
          invoiceNo: doc.invoiceNo || '',
          payments: Array.isArray(doc.payments) ? doc.payments : [],
          sellNote: doc.sellNote || '',
          staffNote: doc.staffNote || '',
          salesChannel: doc.salesChannel || '',
          returns: Array.isArray(doc.returns) ? doc.returns : [],
        });
        setBusiness(String(doc.businessId || business));
        setLocation(String(doc.locationId || location));
        setSaleDate(doc.date ? String(doc.date).slice(0, 10) : saleDate);
        setCounter(doc.counterId ? String(doc.counterId) : '');
        setPayMode(doc.billingType || 'Cash');
        if (isShipmentEnabled(doc.shippingDetails?.enabled)) {
          setShippingDetails({
            ...emptyShipment(),
            ...doc.shippingDetails,
            enabled: true,
            amountInput: doc.shippingDetails.amount ? String(doc.shippingDetails.amount) : '',
            legacyAmount: 0,
          });
        } else {
          const legacyAmt = !doc.shippingDetails && Number(doc.shipping || 0) > 0 ? Number(doc.shipping) : 0;
          setShippingDetails({ ...emptyShipment(), legacyAmount: legacyAmt });
        }
        if (doc.customerId && doc.customerSnapshot) {
          const cid = String(doc.customerId);
          setCustomerOptions((opts) => [
            { value: cid, label: customerLabel(doc.customerSnapshot), customer: doc.customerSnapshot },
            ...opts.filter((o) => o.value !== cid && o.value !== 'walkin'),
          ]);
        }
        setCustomer(doc.customerId ? String(doc.customerId) : 'walkin');
        setSelectedCustomer(doc.customerSnapshot || null);
        setCustomerSearch('');
        const spId = String((doc.items || []).find((l) => l.salesPerson)?.salesPerson || '');
        if (spId) setSalesPerson(spId);
        setItems((doc.items || []).map((l) => ({
          ...l,
          barcode: l.barcode || l.barcodeNo || '',
          name: l.name || l.itemName || '',
          rsp: l.rsp ?? l.rate ?? '',
        })));
      })
      .catch(() => {});
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId]);

  /* Load an existing PosReturn credit note onto a fresh exchange bill when
     opened via /admin/pos/add?exchangeReturn=<posReturnId>. */
  const exchangeReturnLoadedRef = useRef('');
  useEffect(() => {
    if (editId || !exchangeReturnParam || exchangeReturnLoadedRef.current === exchangeReturnParam) return;
    exchangeReturnLoadedRef.current = exchangeReturnParam;
    let off = false;
    fetch(`/api/sell-pos-return/${exchangeReturnParam}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (off || !d?.doc) return;
        const ret = d.doc;
        if (ret.exchangeInvoiceId) {
          setMsg(`Credit note ${ret.invoiceNo || ''} was already used on exchange invoice ${ret.exchangeInvoiceNo || ''}.`);
          return;
        }
        if (ret.businessId) setBusiness(String(ret.businessId));
        if (ret.locationId) setLocation(String(ret.locationId));
        if (ret.customerId) setCustomer(String(ret.customerId));
        setIsExchange(true);
        setExchangeReturnId(String(ret._id));
        setExchangeReturnNo(ret.invoiceNo || '');
        setExchangeInvoiceId(ret.parentInvoiceId ? String(ret.parentInvoiceId) : '');
        setExchangeParentNo(ret.parentInvoice || '');
        setExchangeReason(ret.reason || 'Exchange');
        setItems((ret.items || []).map((l) => ({
          itemId: l.originalItemId || l.barcodeNo,
          barcodeNo: l.barcodeNo || '',
          barcode: l.barcodeNo || '',
          code: l.itemCode || l.code || '',
          itemCode: l.itemCode || l.code || '',
          name: l.itemName || l.description || l.itemCode || '',
          itemName: l.itemName || '',
          description: l.description || l.itemName || '',
          hsn: l.hsn || '',
          gst: Number(l.gst || 0),
          uom: l.uom || '',
          uomType: l.uomType || '',
          qty: Number(l.qty || 1),
          closing: Number(l.qty || 1),
          rsp: Number(l.rsp ?? l.rate ?? 0),
          rate: Number(l.rate ?? l.rsp ?? 0),
          discountPct: Number(l.discountPct || 0),
          discountAmt: l.discountAmt || '',
          salesPerson: l.salesPerson ? String(l.salesPerson) : '',
          image: l.image || '',
          isReturn: true,
          creditLocked: true,
        })));
        setMsg(`Exchange credit note ${ret.invoiceNo || ''} loaded. Scan new replacement items to complete exchange.`);
      })
      .catch(() => {});
    return () => { off = true; };
  }, [editId, exchangeReturnParam]);

  function changeBusiness(value) {
    setBusiness(value);
    setLocation('');
    /* the sales person picked belongs to the previous business */
    setSalesPerson('');
    setCustomer('walkin');
    setSelectedCustomer(null);
    setCustomerSearch('');
    setCustomerOptions([{ value: 'walkin', label: 'Walk-in Customer' }]);
    setRedeemPoints(0);
    setLoyalty(null);
    setShippingDetails(emptyShipment());
    setShippingDraft(emptyShipment());
    setShippingDialogError('');
  }

  function changeLocation(value) {
    setLocation(value);
    if (!editId) {
      setShippingDetails(emptyShipment());
      setShippingDraft(emptyShipment());
      setShippingDialogError('');
    }
  }

  useEffect(() => {
    fetch(`/api/pos-counter?perPage=200&business=${business}&location=${location}`).then((r) => r.json()).then((d) => setCounters((d.rows || [])
      /* the master offers Active / Inactive; retiring a counter should take
         it off the till, not just out of the master list */
      .filter((r) => String(r.status || 'Active').toLowerCase() !== 'inactive')
      .map((r) => ({ value: String(r._id), label: r.counterName })))).catch(() => {});
  }, [business, location]);

  useEffect(() => {
    if (!permsReady) return;
    if (!canReadCustomer) {
      setCustomer('walkin');
      setSelectedCustomer(null);
      setCustomerSearch('');
      setCustomerTypes([]);
      setShowCustomerForm(false);
      setCustomerOptions([{ value: 'walkin', label: 'Walk-in Customer' }]);
    }
    if (!canReadSalesPerson) {
      setSalesPerson('');
      setItems((rows) => (rows.some((r) => r.salesPerson) ? rows.map((r) => (r.salesPerson ? { ...r, salesPerson: '' } : r)) : rows));
    }
  }, [permsReady, canReadCustomer, canReadSalesPerson]);

  useEffect(() => {
    if (!canReadCustomer) {
      setCustomerOptions([{ value: 'walkin', label: 'Walk-in Customer' }]);
      return undefined;
    }
    const selectedOption = customer && customer !== 'walkin' && selectedCustomer
      ? { value: customer, label: customerLabel(selectedCustomer), customer: selectedCustomer }
      : null;
    const baseOptions = selectedOption
      ? [selectedOption, { value: 'walkin', label: 'Walk-in Customer' }]
      : [{ value: 'walkin', label: 'Walk-in Customer' }];

    if (!business) {
      setCustomerOptions(baseOptions);
      return undefined;
    }

    const query = customerSearch.trim();
    /* Avoid full-scan queries on a single typed character; fetch recent 20 when
       empty and server-search once 2+ characters are entered. */
    if (query.length === 1) {
      return undefined;
    }

    let off = false;
    const runFetch = () => {
      const qs = new URLSearchParams({
        pos: '1',
        perPage: query ? '30' : '20',
        business,
        location: location || '',
        search: query,
      });
      fetch(`/api/customer?${qs}`, { cache: 'no-store' })
        .then((r) => r.json())
        .then((d) => {
          if (off) return;
          const rows = Array.isArray(d.rows) ? d.rows : [];
          if (rows.length) {
            const byValue = new Map();
            if (selectedOption) byValue.set(selectedOption.value, selectedOption);
            rows.forEach((r) => {
              const id = String(r._id);
              byValue.set(id, { value: id, label: customerLabel(r), customer: r });
            });
            if (!byValue.has('walkin')) {
              byValue.set('walkin', { value: 'walkin', label: 'Walk-in Customer' });
            }
            setCustomerOptions(Array.from(byValue.values()));
          } else {
            const emptyList = [];
            if (selectedOption) emptyList.push(selectedOption);
            if (query && canCreateCustomer) {
              emptyList.push({ value: 'add-customer', label: 'Add Customer', addCustomer: true });
            }
            emptyList.push({ value: 'walkin', label: 'Walk-in Customer' });
            setCustomerOptions(emptyList);
          }
        })
        .catch(() => {});
    };

    if (!query) {
      runFetch();
      return () => { off = true; };
    }

    const timer = setTimeout(runFetch, 220);
    return () => { off = true; clearTimeout(timer); };
  }, [business, location, customerSearch, customer, selectedCustomer, canReadCustomer, canCreateCustomer]);

  /* Item suggestions for the scan box.

     THE CLEANUP HAS TO CANCEL THE ANSWER, NOT JUST THE TIMER. Clearing the
     timeout alone left a request that had already gone out still running, and
     its `.then` fired after the box had been emptied - so scanning an item
     added the line, cleared the box, and then the dropdown reopened over an
     empty search with the previous query's results still in it. `off` is
     checked before every setState, which is the same guard the business /
     location effect above uses. */
  useEffect(() => {
    const query = code.trim();
    if (!query || !business || !location) { setItemSuggestions([]); return undefined; }

    let off = false;
    const timer = setTimeout(() => {
      fetch(`/api/inventory-barcode-list?perPage=10&groupBy=barcode&business=${business}&location=${location}&search=${encodeURIComponent(query)}`)
        .then((r) => r.json())
        .then((d) => { if (!off) setItemSuggestions(d.rows || []); })
        .catch(() => { if (!off) setItemSuggestions([]); });
    }, 250);

    return () => { off = true; clearTimeout(timer); };
  }, [business, location, code]);

  function updateItem(index, key, value) {
    setItems((rows) => rows.map((row, i) => {
      if (i !== index) return row;
      if (row.creditLocked && (key === 'qty' || key === 'rsp' || key === 'discountPct' || key === 'discountAmt')) return row;
      /* exchange return (red) line: RSP and Disc % stay locked to original bill;
         qty stays locked on 1-pc items, or capped at sold/returnable qty when > 1 */
      if (row.isReturn && (key === 'rsp' || key === 'discountPct' || key === 'discountAmt')) return row;
      if (row.isReturn && key === 'qty') {
        const cfg = posQtyConfig(row);
        const cap = Number(row.closing || 0);
        if (!cfg.allowDecimal && cap <= 1) return row;
        if (cap > 0 && Number(value) > cap) return { ...row, qty: cap };
      }
      return { ...row, [key]: value };
    }));
  }

  /* STOCK ISSUE and STOCK ADDITION are opposite directions of the same
     adjustment, so a line can be one or the other but never both.

     Ticking one CLEARS the other rather than refusing the click: an operator
     who ticks Addition on a line already marked Issue is correcting the
     direction, not making a mistake to be told about, and a checkbox that
     silently does nothing is worse than one that moves.

     Both unticked stays valid, and is the ordinary case - a line that is
     simply being sold adjusts no stock in either direction.

     Enforced here rather than at the server, which files ONE ADJUSTMENT PER
     FLAG (see registerEntry in app/api/sell-pos/route.js). A line carrying
     both produced a Subtraction and an Addition of the same quantity: they
     cancel out, so the stock is right, but the Stock Adjustment screen is
     left holding two documents that together describe nothing. The server
     still reads the two flags independently, so a bill saved before this
     change is unaffected.

     Only FABRICS and PLAIN FABRICS lines may take a Stock - / + (user,
     30-10-2026); the boxes are disabled on every other line. AND the user
     must have the adjustStock permission for POS. */
  /* STOCK − / + QUANTITY BUTTONS (user, 07-12-2026): each press moves the
     line quantity by 0.25. When a CASHIER presses them, Admin / Super Admin
     get an alert in the top-bar bell. Presses on one line are batched - one
     alert ~2.5s after the last press, carrying the quantity before and after -
     so five quick presses make one notification, not five. The server records
     only for the Cashier role (read from the session), so this check is just
     to save a request. */
  const stockPressRef = useRef({});
  function reportStockPress(row, qtyBefore, qtyAfter) {
    if (!isCashier || !business) return;
    const key = String(row.barcodeNo || row.barcode || row.itemId || '');
    const pending = stockPressRef.current[key] || { qtyBefore: Number(qtyBefore) || 0, presses: 0 };
    clearTimeout(pending.timer);
    pending.presses += 1;
    pending.qtyAfter = Number(qtyAfter) || 0;
    pending.timer = setTimeout(() => {
      delete stockPressRef.current[key];
      const change = roundStepQty(pending.qtyAfter - pending.qtyBefore, 2);
      if (!change) return;
      fetch('/api/notifications/pos-stock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          business, location, finYear,
          barcode: row.barcodeNo || row.barcode || '',
          itemCode: row.itemCode || '',
          description: row.description || row.printDescription || row.name || '',
          unit: posQtyConfig(row).unit,
          qtyBefore: pending.qtyBefore, qtyAfter: pending.qtyAfter, change, presses: pending.presses,
        }),
      }).catch(() => { /* an alert that fails to send must never block billing */ });
    }, 2500);
    stockPressRef.current[key] = pending;
  }

  /* the exchange return (red) line is locked - no Stock - / + on it (user, 08-12-2026) */
  /* (user, 08-12-2026) the Fabrics / Plain Fabrics-only limit is lifted -
     every sale line may take a Stock - / +; only the exchange return line
     and users without the adjustStock permission are locked out. */
  const stockAdjustable = (row) => canAdjustStock && !row?.isReturn;
  function setStockFlag(index, key, checked) {
    const other = key === 'stockIssue' ? 'stockAddition' : 'stockIssue';
    setItems((rows) => rows.map((row, i) => (
      i === index && stockAdjustable(row)
        ? { ...row, [key]: checked, [other]: checked ? false : row[other] }
        : row
    )));
  }

  /* ==================================================== scanning ========

     A scan now goes to /api/barcode/scan with intent SELL, so the SERVER
     decides whether the unit may be sold: it refuses one that is already
     sold, one that is in transit on a transfer, and one held at another
     location, and says which. The till previously searched the barcode LIST
     and took the first row, which reported none of that - a barcode already
     billed at the next counter came back looking perfectly sellable.

     Falls back to the item master only when the code is not a barcode at
     all, which is how a loose item or a search by name still reaches the
     bill.
     ==================================================================== */
  /* ARROW UP / DOWN REORDER THE BILL.

     The highlighted line (activeRow) swaps places with the one above or
     below it, and stays highlighted so it can be walked further. Nothing
     about the line changes - only its position on the bill.

     Keys aimed at a real field are left alone: the Qty / RSP / Disc boxes
     and the dropdowns use the arrows themselves. The scan box is the one
     exception, because an arrow there does nothing - unless its suggestion
     list is open. */
  useEffect(() => {
    function onKey(e) {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      const el = e.target;
      const tag = String(el?.tagName || '').toLowerCase();
      const inField = tag === 'input' || tag === 'textarea' || tag === 'select' || el?.isContentEditable;
      if (inField && el?.dataset?.scanTarget === undefined) return;
      if (inField && itemSuggestions.length) return;
      if (activeRow === null) return;

      const to = activeRow + (e.key === 'ArrowUp' ? -1 : 1);
      if (to < 0 || to >= items.length) return;
      e.preventDefault();
      setItems((rows) => {
        const next = [...rows];
        [next[activeRow], next[to]] = [next[to], next[activeRow]];
        return next;
      });
      setActiveRow(to);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeRow, items.length, itemSuggestions.length]);

  /* Esc = BILL IT. With items on the bill and nothing else open, Esc opens
     the payment popup (Multiple Pay); Esc again closes it back to the bill.
     Any other popup open (calculator, held bills, customer form, shipping,
     image preview) keeps Esc for itself. */
  /* MANDATORY BEFORE PAY (user, 21-10-2026): a sales person on every line
     (the header pick fills new lines; each line can also be set on its own),
     the cash counter and the cashier. Checked when Pay is clicked, before
     the payment popup opens, and again on submit. '' = all present. */
  const noSalesPerson = canReadSalesPerson ? items.filter((item) => !item.salesPerson).length : 0;
  /* a quantity on every line - an MTR line can be left at 0 or "0." while typing (22-10-2026) */
  const noQty = items.some((item) => !(Number(item.qty) > 0));
  const overReturnQtyItem = items.find(
    (item) => item.isReturn && Number(item.closing || 0) > 0 && Number(item.qty || 0) > Number(item.closing) + 0.0005
  );
  const payBlockMsg = noQty ? 'Please enter the quantity on every line.'
    : overReturnQtyItem
    ? `Return quantity for ${overReturnQtyItem.barcodeNo || overReturnQtyItem.name} cannot exceed ${overReturnQtyItem.closing}.`
    : noSalesPerson
    ? (noSalesPerson === items.length ? 'Please select the Sales Person.' : 'Please select the Sales Person on every line (' + noSalesPerson + ' line(s) missing).')
    : !counter ? 'Please select the Cash Counter.'
      : !String(cashier || '').trim() ? 'Cashier is missing - please log in again.' : '';
  /* TOP SALES PERSON -> ROWS (user, 21-10-2026): picking it at the top also
     sets it on the item rows already on the bill that are empty or still
     carry the previous top pick; a row set by hand to someone else keeps
     its own. New scans take the top pick as before. */
  function pickHeaderSalesPerson(value) {
    if (!canReadSalesPerson) return;
    const previous = salesPerson;
    setSalesPerson(value);
    setItems((rows) => rows.map((row) => (!row.salesPerson || row.salesPerson === previous ? { ...row, salesPerson: value || '' } : row)));
  }
  function openPay() {
    if (payBlockMsg) { setMsg(payBlockMsg); beep('err'); return; }
    setShowMultiplePay(true);
  }

  useEffect(() => {
    function onEsc(e) {
      if (e.key !== 'Escape') return;
      if (showMultiplePay) { e.preventDefault(); setShowMultiplePay(false); return; }
      if (showCalc || showHolds || showCustomerForm || showShipping || previewImage) return;
      if (!items.length) return;
      e.preventDefault();
      openPay();
    }
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showMultiplePay, showCalc, showHolds, showCustomerForm, showShipping, previewImage, items.length, payBlockMsg]);

  const scannedCodes = useMemo(
    () => items.filter((row) => !row.isReturn).map((row) => row.barcodeNo).filter(Boolean),
    [items]
  );
  const scannedReturnCodes = useMemo(
    () => items.filter((row) => row.isReturn).map((row) => row.barcodeNo).filter(Boolean),
    [items]
  );

  /* The same list, but readable BEFORE React has re-rendered.

     scannedCodes above is state-derived, and a scan is asynchronous: three
     quick triggers of a scanner all start while `items` is still empty, all
     send `scanned: []`, and the server's duplicate check has nothing to catch
     them with - so one piece of stock lands on the bill three times.

     This ref is appended the instant a line is accepted, so the second scan
     sees the first. It is re-derived from `items` whenever they change, which
     is what lets a removed row be scanned again and what clears it on Clear
     Screen and after a sale. Sale and return barcodes are tracked separately
     so returning and re-billing the same barcode in an exchange is allowed. */
  const scannedRef = useRef([]);
  useEffect(() => { scannedRef.current = scannedCodes; }, [scannedCodes]);
  const scannedReturnRef = useRef([]);
  useEffect(() => { scannedReturnRef.current = scannedReturnCodes; }, [scannedReturnCodes]);

  const addScanned = useCallback(async (raw) => {
    /* ALWAYS SEARCHED IN CAPITALS (user, 26-10-2026). The app shows every
       text box in capitals (globals.css) but a small-letter value stayed
       small, and the barcode match is exact - so a typed "7a3075" looked
       like 7A3075 yet came back "No item or barcode found". Barcodes are
       stored in capitals; item / name searches ignore case anyway. */
    const query = String(raw || '').trim().toUpperCase();
    if (!query) return;

    /* An exchange line has to be traceable to the sale it is coming back
       from, so the invoice number is collected before anything is scanned. */


    if (!business || !location) {
      setMsg('Choose the business and location before scanning.');
      beep('err');
      return;
    }

    /* When Exchange is active and either no return row is on the bill yet OR
       the cashier toggled "Return Another Item", look up the sold item on its
       original invoice; otherwise scan new replacement goods via SELL rules. */
    const hasReturnRow = items.some((r) => r.isReturn);
    const isReturnLeg = isExchange && (!hasReturnRow || exchangeScanMode === 'return');

    if (isReturnLeg && exchangeInvoiceId) {
      if (scannedReturnRef.current.some((b) => String(b).toUpperCase() === query)) {
        setMsg(`Barcode ${query} is already on the return list for this exchange.`);
        beep('err');
        return;
      }
      setExchangeBusy(true);
      try {
        const res = await lookupReturn(query, scannedReturnRef.current, { invoiceId: exchangeInvoiceId });
        if (!res.ok) { setMsg(res.error); beep('err'); return; }
        let matchedRow = null;
        try {
          const qs = new URLSearchParams({ code: res.unit.barcodeNo || query, business, location: location || '' });
          const recentRes = await fetch('/api/sell-pos/recent?' + qs, { cache: 'no-store' }).then((r) => r.json());
          matchedRow = (recentRes.rows || []).find((r) => String(r._id) === String(exchangeInvoiceId)) || null;
        } catch { /* fall back to unit values if recent metadata fetch fails */ }
        const avail = Number(res.unit.returnableQty ?? matchedRow?.availableQty ?? 1);
        addBarcodeUnit(res.unit, {
          isReturn: true,
          ...(matchedRow?.salesPerson ? { salesPerson: matchedRow.salesPerson } : {}),
          ...(matchedRow && Number(matchedRow.rsp) >= 0 ? { rsp: matchedRow.rsp } : {}),
          ...(matchedRow && Number(matchedRow.discountPct) >= 0 ? { discountPct: matchedRow.discountPct } : {}),
          ...(avail > 0 && avail < 1 ? { qty: avail } : {}),
        });
        setExchangeScanMode('sale');
      } finally {
        setExchangeBusy(false);
      }
      return;
    }

    /* Exchange (first return): the piece decides the invoice, not the other way
       round. Its past sales are listed and the operator picks one; the actual
       return scan runs from that choice in takeExchangePick(). */
    if (isReturnLeg) {
      setExchangeBusy(true);
      try {
        const qs = new URLSearchParams({ code: query, business, location: location || '' });
        const r = await fetch('/api/sell-pos/recent?' + qs, { cache: 'no-store' });
        const d = await r.json();
        const rows = d.rows || [];
        if (!rows.length) {
          setMsg(`No past sale found for "${query}".`);
          beep('err');
          return;
        }
        setExchangePick({ code: query, rows });
        setCode('');
      } catch {
        setMsg('Could not look up past sales for that item.');
        beep('err');
      } finally {
        setExchangeBusy(false);
      }
      return;
    }

    const res = await lookupBarcode(query, scannedRef.current);

    if (res.ok) {
      addBarcodeUnit(res.unit, { isReturn: false });
      return;
    }

    /* A code the barcode engine does not recognise may still be an item
       code or a product name - fall through to the item master. Anything
       else is a real refusal and must be shown, not swallowed. */
    if (res.code !== 'BARCODE_NOT_FOUND') {
      setMsg(res.error);
      
      beep('err');
      return;
    }

    try {
      const response = await fetch(`/api/item?perPage=10&business=${business}&search=${encodeURIComponent(query)}`);
      const data = await response.json();
      const hit = (data.rows || [])[0];
      if (!hit) { setMsg(`No item or barcode found for "${query}"`); beep('err'); return; }

      const detail = await fetch(`/api/item/${hit._id}/detail`).then((r) => r.json()).catch(() => ({}));
      const item = detail.item || {};
      const product = {
        itemId: hit._id, barcodeNo: '', barcode: '',
        code: item.itemCode || hit.itemCode || hit.name,
        itemCode: item.itemCode || hit.itemCode || '',
        name: item.name || hit.name,
        description: item.description || hit.description || item.name || hit.name,
        hsn: item.hsnCode || '', gst: Number(item.slabs?.[0]?.igst || 0), qty: 1,
        rsp: Math.trunc(Number(item.rsp ?? hit.rsp ?? 0)), discountPct: 0, image: hit.image || '',
        uom: item.uom || '', salesPerson: canReadSalesPerson ? (salesPerson || '') : '',
      };
      setItems((rows) => [{ ...product, isReturn: false }, ...rows]);
      setActiveRow(0);
      setSelectedProduct(product);
      setCode(''); setMsg('');
      beep('ok');
    } catch {
      setMsg('Item lookup failed');
      beep('err');
    }
  }, [business, location, lookupBarcode, lookupReturn, scannedCodes, salesPerson, beep, isExchange, exchangeScanMode, exchangeInvoiceId, items, canReadSalesPerson]);

  /* The physical scanner: listens on the window, so it works with focus
     anywhere on the till - which is the requirement that the operator should
     not have to click into the search box first. */
  useScanner(addScanned, { enabled: Boolean(business && location) });

  /* Kept as the name the search box and the suggestion list already call. */
  function scan() { return addScanned(code); }

  /* The operator has chosen which sale the piece is coming back from. The scan
     runs now, against THAT invoice, so the engine still refuses a piece that
     was not sold on it. The line inherits the sales person off the chosen sale
     - a return belongs to whoever made it, not to whoever is at the till. */
  async function takeExchangePick(row) {
    if (Number(row.availableQty ?? 1) <= 0.0005) {
      setMsg(`Barcode ${row.barcodeNo || exchangePick?.code || ''} on ${row.invoiceNo || 'this invoice'} has already been returned in full.`);
      beep('err');
      return;
    }
    setExchangeBusy(true);
    try {
      const res = await lookupReturn(
        row.barcodeNo || exchangePick?.code || '',
        scannedReturnRef.current,
        { invoiceId: row._id }
      );
      if (!res.ok) { setMsg(res.error); beep('err'); return; }
      setExchangeInvoiceId(row._id);
      setExchangeParentNo(row.invoiceNo || '');
      const avail = Number(res.unit.returnableQty ?? row.availableQty ?? row.qty ?? 1);
      addBarcodeUnit(res.unit, {
        isReturn: true,
        ...(row.salesPerson ? { salesPerson: row.salesPerson } : {}),
        ...(Number(row.rsp) >= 0 ? { rsp: row.rsp } : {}),
        ...(Number(row.discountPct) >= 0 ? { discountPct: row.discountPct } : {}),
        ...(row.discountAmt !== '' && row.discountAmt != null ? { discountAmt: row.discountAmt } : {}),
        ...(avail > 0 && avail < 1 ? { qty: avail } : {}),
      });
      setExchangePick(null);
      setExchangeScanMode('sale');
      beep('ok');
    } finally {
      setExchangeBusy(false);
    }
  }

  /* Adds a unit the server has just validated. Newest first, so the piece just
     scanned is the top row and the operator does not have to look down a long
     bill to confirm it landed.

     Exchange is unaffected: isReturn is decided from what is already on the
     bill, not from position, so the first piece scanned is still the return
     however the rows are ordered - it just sits at the BOTTOM once other
     lines are added on top of it. */
  /* `overrides` lets the exchange leg carry values belonging to the ORIGINAL
     sale rather than to current till state - the sales person being the one
     that matters. */
  function addBarcodeUnit(unit, overrides = {}) {
    const lineIsReturn = Boolean(overrides.isReturn);
    const activeRef = lineIsReturn ? scannedReturnRef : scannedRef;
    const already = unit.barcodeNo
      && activeRef.current.some((b) => String(b) === String(unit.barcodeNo));
    if (already) {
      setMsg(
        lineIsReturn
          ? `Barcode ${unit.barcodeNo} is already added as a return on this exchange.`
          : 'Barcode ' + unit.barcodeNo + ' is already on this bill.'
      );
      beep('err');
      setCode('');
      setItemSuggestions([]);
      return;
    }
    if (unit.barcodeNo) activeRef.current = [...activeRef.current, unit.barcodeNo];

    const product = {
      itemId: unit._id,
      barcodeNo: unit.barcodeNo,
      barcode: unit.barcodeNo,
      code: unit.itemCode || unit.itemName,
      itemCode: unit.itemCode || '',
      name: unit.itemName || unit.description || unit.itemCode,
      itemName: unit.itemName || unit.description || unit.itemCode,
      description: unit.description || unit.itemName || '',
      hsn: unit.hsn || '',
      gst: Number(unit.gst || 0),
      uom: unit.uom || '',
      uomType: unit.uomType || '',
      /* the label's group - decides whether the Stock - / + boxes are offered (30-10-2026) */
      groupName: unit.groupName || '',
      batchType: unit.batchType || '',
      /* Always starts at 1 - the customer is usually buying one of what was
         scanned, and a batch barcode holding 16 metres should not bill all 16
         because it was passed over the scanner.

         The unit's full quantity is still carried, as `closing` below: it is
         the ceiling the stepper enforces, so 1 to 16 is reachable but 17 is
         not. */
      qty: 1,
      /* This barcode's own stock quantity, straight off the barcodeLabel row
         the server just validated - what prints as "Closing: n" and caps the
         QTY stepper. Kept separate from `qty` above, which is the quantity
         being SOLD and is edited by the operator. On a POS_RETURN scan the
         server attaches `returnableQty` - the invoice's remaining returnable
         amount - which wins here because stock qty is the wrong ceiling for
         a return (a sold unit's stock row can hold less than was billed). */
      closing: Number(unit.returnableQty ?? unit.availableQty ?? unit.qty) || 0,
      /* whole rupees - the paise are dropped, as everywhere on the till */
      rsp: Math.trunc(Number(unit.offerPrice || unit.rsp || 0)),
      discountPct: 0,
      image: unit.image || '',
      grcNo: unit.grcNo || '',
      salesPerson: canReadSalesPerson ? (salesPerson || '') : '',
      ...(canReadSalesPerson ? overrides : { ...overrides, salesPerson: '' }),
      isReturn: lineIsReturn,
    };
    setItems((rows) => [product, ...rows]);
    setActiveRow(0);
    setSelectedProduct(product);
    setItemSuggestions([]);
    setCode('');
    setMsg('');

    /* Where the cursor goes next depends on what was scanned.

       BATCH  - one barcode stands for a whole lot, so the quantity is still
                unknown: the cursor lands in that row's Qty box, which clears
                itself ready to type.
       UNIQUE - one barcode is one piece, quantity already known: the cursor
                goes straight back to the scan box for the next item.

       Requested through state rather than moved here directly. The row does
       not exist in the DOM until React has committed this update, and a
       requestAnimationFrame can fire before that commit - which is why the
       first attempt silently did nothing. The effect below runs after the
       commit, when the input is really there. */
    /* The jump into a BATCH row's Qty box is switched off (user,
       13-10-2026): every scan, batch or unique, hands the cursor back to the
       scan box. The cashier clicks the Qty box when a batch quantity needs
       changing. The 'qty' target is left in the effect above, unused. */
    setFocusAfterAdd('scan');
    beep('ok');
  }

  /* The suggestion list hands over a row from the barcode list, which is a
     display shape rather than a validated unit - so it goes back through the
     same scan path instead of being trusted. */
  function addBarcodeItem(barcodeHit) {
    return addScanned(barcodeHit.barcodeNo || barcodeHit.itemCode);
  }

  const loadHolds = useCallback(async () => {
    if (!business || !location) { setHolds([]); return; }
    try {
      const qs = new URLSearchParams({ business, location, finYear });
      const r = await fetch('/api/pos-hold?' + qs, { cache: 'no-store' });
      const d = await r.json();
      setHolds(d.rows || []);
    } catch { /* the badge is not worth an error banner */ }
  }, [business, location, finYear]);

  useEffect(() => { loadHolds(); }, [loadHolds]);

  /* "Last Bill" label beside Main Reports (user, 21-10-2026) - the newest
     bill number for this business / location / year. Saving a bill leaves
     for the receipt, so loading on scope change is enough. */
  const [lastBillNo, setLastBillNo] = useState('');
  useEffect(() => {
    if (!business) { setLastBillNo(''); return undefined; }
    let live = true;
    const qs = new URLSearchParams({ business, location: location || '', finYear });
    fetch('/api/sell-pos/last?' + qs, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { if (live) setLastBillNo(d.invoiceNo || ''); })
      .catch(() => { if (live) setLastBillNo(''); });
    return () => { live = false; };
  }, [business, location, finYear]);

  /* Park the current bill and clear the screen for the next customer. */
  async function holdBill() {
    if (!items.length) { setMsg('Add an item before holding the bill.'); beep('err'); return; }
    setHolding(true);
    try {
      const record = selectedCustomer || customerOptions.find((o) => o.value === customer)?.customer;
      const r = await fetch('/api/pos-hold', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          business, location, finYear,
          data: {
            date: saleDate,
            customerId: canReadCustomer && customer !== 'walkin' ? customer : null,
            customerName: canReadCustomer ? (customerOptions.find((o) => o.value === customer)?.label || '') : '',
            customerContact: canReadCustomer ? (record?.billingMobile || '') : '',
            customerSnapshot: canReadCustomer && customer !== 'walkin' ? (record || null) : null,
            counterId: counter || null,
            billingType: payMode,
            exempted: 'NO',
            salesPerson: canReadSalesPerson ? salesPerson : '',
            items: canReadSalesPerson ? items : items.map(({ salesPerson: _sp, ...rest }) => rest),
            shipping: isShipmentEnabled(computedShipping.enabled) ? Number(shipping || 0) : 0,
            shippingDetails: isShipmentEnabled(computedShipping.enabled) ? computedShipping : { ...DEFAULT_SHIPMENT_DETAILS, enabled: false },
            totalAmount: netAmount,
            totalQty: qty,
          },
        }),
      });
      const d = await r.json();
      if (!r.ok) { setMsg(d.error || 'Could not hold this bill'); beep('err'); return; }

      clearTill();
      await loadHolds();
      setMsg('Bill held at ' + d.holdNo + '. Resume it from Held.');
      beep('ok');
    } catch {
      setMsg('Could not hold this bill');
      beep('err');
    } finally {
      setHolding(false);
    }
  }

  /* Everything the Hold and Clear Screen paths both have to reset. Kept in one
     place so a new till field cannot be added to one and forgotten in the
     other - which is how a "cleared" screen keeps the last customer. */
  function clearTill() {
    setItems([]);
    scannedRef.current = [];
    scannedReturnRef.current = [];
    setActiveRow(null);
    /* the next bill is a different bill, and may be a different customer */
    setRedeemPoints(0);
    setLoyalty(null);
    setSelectedProduct(null);
    setCustomer('walkin');
    setSelectedCustomer(null);
    setCounter('');
    setPayMode('Cash');
    setSalesPerson('');
    setShippingDetails(emptyShipment());
    setShippingDraft(emptyShipment());
    setShippingDialogError('');
    setLineDiscPct('');
    setLineDiscAmt('');
    setIsExchange(false);
    setExchangeScanMode('return');
    setExchangePick(null);
    setExchangeInvoiceId('');
    setExchangeParentNo('');
    setExchangeReturnId('');
    setExchangeReturnNo('');
    setExchangeReason('Exchange');
    if (isCashier && !editId) setSaleDate(todayYmd());
  }

  /* BILL IN PROGRESS SURVIVES A PAGE REFRESH (user, 22-10-2026). The lines
     and the picks around them are kept in this browser's localStorage, one
     copy per business / location / year, and put back when the till opens
     on that scope with an empty bill. The copy is dropped when the bill is
     emptied (Clear Screen, Hold, last line removed) and when it is saved,
     so a billed sale can never come back. Stock is re-checked by the server
     on save as always. */
  const draftKey = business && location && user?.id
    ? `posTillDraft:${isCashier ? user.id + ':' : ''}${business}:${location}:${finYear}`
    : '';
  const draftLoadedRef = useRef('');      // the scope whose copy has been read
  const draftJustLoadedRef = useRef(false);
  useEffect(() => {
    if (editId || exchangeReturnParam) return;
    if (!draftKey || draftLoadedRef.current === draftKey) return;
    draftLoadedRef.current = draftKey;
    draftJustLoadedRef.current = true;
    if (items.length) return;
    setShippingDetails(emptyShipment());
    setShippingDraft(emptyShipment());
    setShippingDialogError('');
    try {
      const saved = JSON.parse(window.localStorage.getItem(draftKey) || 'null');
      if (!saved || !Array.isArray(saved.items) || !saved.items.length) return;
      setItems(canReadSalesPerson ? saved.items : saved.items.map(({ salesPerson: _sp, ...rest }) => rest));
      setActiveRow(null);
      setSalesPerson(canReadSalesPerson ? (saved.salesPerson || '') : '');
      setCounter(saved.counter || '');
      setPayMode(saved.payMode || 'Cash');
      if (isShipmentEnabled(saved.shippingDetails?.enabled)) {
        setShippingDetails({
          ...emptyShipment(),
          ...saved.shippingDetails,
          enabled: true,
          amountInput: saved.shippingDetails.amountInput !== undefined
            ? saved.shippingDetails.amountInput
            : (Number(saved.shippingDetails.amount || 0) > 0 ? String(saved.shippingDetails.amount) : ''),
          legacyAmount: 0,
        });
      } else {
        setShippingDetails(emptyShipment());
      }
      setLineDiscPct(saved.lineDiscPct || '');
      setLineDiscAmt(saved.lineDiscAmt || '');
      setSelectedProduct(saved.selectedProduct || null);
      if (canReadCustomer && saved.customer && saved.customer !== 'walkin' && saved.customerOption) {
        setCustomerOptions((rows) => [saved.customerOption, ...rows.filter((r) => r.value !== saved.customerOption.value && r.value !== 'walkin')]);
        setCustomer(saved.customer);
        setSelectedCustomer(saved.selectedCustomer || null);
      }
    } catch { /* storage blocked or a bad copy - start empty */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);
  useEffect(() => {
    if (editId || exchangeReturnParam || isExchange || items.some((r) => r.isReturn)) return;
    if (!draftKey || draftLoadedRef.current !== draftKey) return;
    /* the render that read the copy still has the empty bill - skip it so
       the copy is not wiped before it lands */
    if (draftJustLoadedRef.current) { draftJustLoadedRef.current = false; return; }
    if (submittingRef.current) return;
    try {
      if (!items.length) { window.localStorage.removeItem(draftKey); return; }
      const customerOption = customer !== 'walkin' ? customerOptions.find((o) => o.value === customer) || null : null;
      window.localStorage.setItem(draftKey, JSON.stringify({
        items,
        salesPerson,
        counter,
        payMode,
        shipping: isShipmentEnabled(computedShipping.enabled) ? Number(shipping || 0) : 0,
        shippingDetails: isShipmentEnabled(computedShipping.enabled) ? computedShipping : null,
        lineDiscPct,
        lineDiscAmt,
        selectedProduct,
        customer,
        selectedCustomer,
        customerOption: customerOption && { value: customerOption.value, label: customerOption.label, customer: customerOption.customer },
      }));
    } catch { /* storage full or blocked - the bill still works, it just won't survive a refresh */ }
  }, [draftKey, items, salesPerson, counter, payMode, shipping, shippingDetails, lineDiscPct, lineDiscAmt, selectedProduct, customer, selectedCustomer, customerOptions]);

  /* Pull a parked bill back onto the screen. The hold is deleted as it is
     resumed, so the same one cannot be opened at two counters and billed
     twice. */
  async function resumeHold(id) {
    try {
      const r = await fetch('/api/pos-hold/' + id, { cache: 'no-store' });
      const d = await r.json();
      if (!r.ok || !d.doc) { setMsg('That held bill is no longer available'); beep('err'); return; }

      const h = d.doc;
      const resumedItems = Array.isArray(h.items) ? h.items : [];
      setItems(canReadSalesPerson ? resumedItems : resumedItems.map(({ salesPerson: _sp, ...rest }) => rest));
      setActiveRow(null);
      setRedeemPoints(0);
      setLoyalty(null);
      if (canReadCustomer && h.customerId) {
        const resumedId = String(h.customerId);
        const resumedSnap = h.customerSnapshot || null;
        const resumedLabel = h.customerName
          || (resumedSnap ? customerLabel(resumedSnap) : '')
          || resumedId;
        setCustomerOptions((rows) => [
          { value: resumedId, label: resumedLabel, customer: resumedSnap },
          ...rows.filter((row) => row.value !== resumedId && row.value !== 'walkin'),
        ]);
        setCustomer(resumedId);
        setSelectedCustomer(resumedSnap);
      } else {
        setCustomer('walkin');
        setSelectedCustomer(null);
      }
      setCounter(h.counterId ? String(h.counterId) : '');
      setPayMode(h.billingType || 'Cash');
      setSalesPerson(canReadSalesPerson ? (h.salesPerson || '') : '');
      if (isShipmentEnabled(h.shippingDetails?.enabled)) {
        setShippingDetails({
          ...emptyShipment(),
          ...h.shippingDetails,
          enabled: true,
          amountInput: h.shippingDetails.amount ? String(h.shippingDetails.amount) : '',
          legacyAmount: 0,
        });
      } else {
        const legacyAmt = !h.shippingDetails && Number(h.shipping || 0) > 0 ? Number(h.shipping) : 0;
        setShippingDetails({ ...emptyShipment(), legacyAmount: legacyAmt });
      }
      if (isCashier) setSaleDate(todayYmd());
      else if (h.date) setSaleDate(String(h.date).slice(0, 10));

      await fetch('/api/pos-hold/' + id, { method: 'DELETE' });
      setShowHolds(false);
      await loadHolds();
      setMsg('');
      beep('ok');
    } catch {
      setMsg('Could not resume that bill');
      beep('err');
    }
  }

  async function discardHold(id) {
    if (!window.confirm('Discard this held bill?')) return;
    await fetch('/api/pos-hold/' + id, { method: 'DELETE' }).catch(() => {});
    await loadHolds();
  }

  function useExistingCustomer(existing) {
    if (!existing?._id) return;
    const id = String(existing._id);
    const option = { value: id, label: customerLabel(existing), customer: existing };
    setRedeemPoints(0);
    setLoyalty(null);
    setCustomerOptions([option, { value: 'walkin', label: 'Walk-in Customer' }]);
    setCustomer(id);
    setSelectedCustomer(existing);
    setCustomerSearch('');
    setCustomerFormError('');
    setExistingCustomerMatches([]);
    setShowCustomerForm(false);
    setMsg('');
  }

  async function saveCustomer(event) {
    event.preventDefault();
    setCustomerFormError('');
    setExistingCustomerMatches([]);
    if (!customerForm.typeId) {
      setCustomerFormError('Create a customer type in Customer Type master first.');
      return;
    }
    setSavingCustomer(true);

    const payload = customerForm.businessType === 'Registered'
      ? {
        ...customerForm,
        firstName: String(customerForm.firstName || '').trim()
          || String(customerForm.businessName || '').trim(),
        prefix: '',
        gender: '',
      }
      : { ...customerForm, gstNo: '', businessName: '' };

    try {
      const response = await fetch('/api/customer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ business, location, quick: true, data: payload }) });
      const data = await response.json();
      if (response.status === 409 && (data.existingCustomers?.length || data.existingCustomer)) {
        const matches = Array.isArray(data.existingCustomers) && data.existingCustomers.length
          ? data.existingCustomers
          : [data.existingCustomer];
        setExistingCustomerMatches(matches);
        setCustomerFormError(data.error || 'A customer with this mobile number already exists.');
        return;
      }
      if (!response.ok) throw new Error(data.errors ? Object.values(data.errors).join(', ') : data.error || 'Unable to save customer');
      const savedCustomer = {
        ...customerForm,
        contactId: data.customer?.contactId || '',
        _id: data.id,
        typeId: data.customer?.typeId || customerForm.typeId,
        scope: data.customer?.scope || '',
        locationIds: data.customer?.locationIds || [],
      };
      const option = { value: data.id, label: customerLabel(savedCustomer), customer: savedCustomer };
      setRedeemPoints(0);
      setLoyalty(null);
      setCustomerOptions([option, { value: 'walkin', label: 'Walk-in Customer' }]);
      setCustomer(data.id);
      setSelectedCustomer(savedCustomer);
      setCustomerSearch('');
      setShowCustomerForm(false);
      setCustomerForm({ ...CUSTOMER_DEFAULTS, typeId: customerForm.typeId });
      setMsg('');
    } catch (error) { setCustomerFormError(error.message); } finally { setSavingCustomer(false); }
  }

  function closeCustomerForm() {
    setShowCustomerForm(false);
    setCustomerFormError('');
    setExistingCustomerMatches([]);
    setCustomerSearch('');
    setCustomer('walkin');
    setSelectedCustomer(null);
    setRedeemPoints(0);
    setLoyalty(null);
  }

  /* Opens a blank Add Customer form. Reached two ways: the "add" row the
     dropdown offers when a searched phone number matches nobody, and the +
     button next to the picker - the deployed till has both. Any digits already
     typed into the search box are carried into Mobile so they are not retyped. */
  function openCustomerForm() {
    if (!canCreateCustomer) return;
    setCustomerFormError('');
    setExistingCustomerMatches([]);
    setCustomer('walkin');
    setSelectedCustomer(null);
    setRedeemPoints(0);
    setLoyalty(null);
    setCustomerForm((current) => ({
      ...CUSTOMER_DEFAULTS,
      /* POS CUSTOMER is the default for every role; the operator may pick
         any other Customer contact type before saving */
      typeId: posTypeId || retailFirst(customerTypes) || current.typeId || '',
      billingMobile: customerSearch.trim(),
    }));
    setShowCustomerForm(true);
  }

  /* The type options load asynchronously. If the modal is already open when
     they arrive (or the role answer lands after it opened), a cashier's Type
     box is re-pinned to POS CUSTOMER rather than left on whatever it had. */
  useEffect(() => {
    /* fill an EMPTY type with POS CUSTOMER once the options arrive - never
       overwrite a type the operator already picked */
    if (!showCustomerForm || !posTypeId) return;
    setCustomerForm((current) => (
      current.typeId ? current : { ...current, typeId: posTypeId }
    ));
  }, [isCashier, showCustomerForm, posTypeId]);

  function selectCustomer(value) {
    const option = customerOptions.find((row) => row.value === value);
    if (option?.addCustomer) { openCustomerForm(); return; }
    setRedeemPoints(0);
    setLoyalty(null);
    if (!value || value === 'walkin') {
      setCustomer('walkin');
      setSelectedCustomer(null);
      setCustomerSearch('');
      return;
    }
    setCustomer(value);
    setSelectedCustomer(option?.customer || null);
    setCustomerSearch('');
  }

  /* A line added in exchange mode is stock coming back, so its money and its
     quantity both carry a minus. The row keeps a POSITIVE qty on screen - the
     cashier counts pieces, not signed pieces - and the sign is applied here,
     once, where every total is derived. */
  const rows = items.map((row) => {
    const sign = row.isReturn ? -1 : 1;
    const gross = Number(row.rsp || 0) * Number(row.qty || 0);
    /* TWO WAYS TO DISCOUNT A LINE, and the LAST BOX TYPED is the truth:
       discountAmt is an explicit rupee figure (the Disc Amt column), discountPct
       the percentage (Disc %). Typing one clears the other, so at most one is
       ever set - an amount still wins if both somehow exist. The amount is
       clamped to the line gross so a line can never go negative. */
    const amtRaw = row.discountAmt;
    const amtNum = amtRaw === '' || amtRaw == null ? NaN : Number(amtRaw);
    const hasAmt = Number.isFinite(amtNum);
    const amt = hasAmt ? Math.min(Math.max(amtNum, 0), gross) : 0;
    const pct = Math.min(100, Math.max(0, Number(row.discountPct || 0) || 0));
    const discountAmount = hasAmt
      ? round2(sign * amt)
      : round2(sign * gross * pct / 100);
    /* net = gross - discount, not gross * (1 - pct): the two must sum to the
       gross exactly, otherwise a percentage like 10.5 on 1165 leaves the
       lineTotal a paisa away from discountAmount + net. */
    const lineTotal = round2(sign * gross - discountAmount);
    /* what the Disc % box shows: the typed text in pct mode; in amount mode
       the percentage that reproduces the amount to 2dp - editing it switches
       the line back to pct mode. */
    const discountPctDisplay = hasAmt
      ? (gross > 0 ? String(Math.round(Math.min(100, (amt / gross) * 100) * 100) / 100) : '')
      : (row.discountPct ?? '');
    return { ...row, discountAmount, lineTotal, discountPctDisplay };
  });
  const qty = roundStepQty(rows.reduce((sum, row) => sum + (row.isReturn ? -1 : 1) * Number(row.qty || 0), 0), 2);
  /* The same total split into pieces and metres - 1 saree and 10.5 metres
     is not 11.5 of anything. A barcoded line carries its own uomType; any
     other line is read from its UOM text by uomTypeOf(), the app's one rule
     for "is this metres" (the POS list's Qty Sold card uses the same). */
  const qtyOf = (kind) => Math.round(rows.reduce((sum, row) => {
    const stored = String(row.uomType || '').trim().toUpperCase();
    const type = stored === 'PC' || stored === 'MTR' ? stored : uomTypeOf(row.uom);
    return type === kind ? sum + (row.isReturn ? -1 : 1) * Number(row.qty || 0) : sum;
  }, 0) * 100) / 100;
  const qtyPc = qtyOf('PC');
  const qtyMtr = qtyOf('MTR');
  
  // sagar


  // const billValue = rows.reduce((sum, row) => sum + row.lineTotal, 0);
  // const tax = exempted ? 0 : rows.reduce((sum, row) => sum + row.lineTotal * Number(row.gst || 0) / 100, 0);
  // /* Net amount = goods + tax + shipping. Every place that used to add
  //    `billValue + tax` now reads this, so the footer, the Total Payable bar,
  //    the payment dialog and the figure POSTed to the server cannot drift
  //    apart once a shipping charge is on the bill. */
  // const netAmount = billValue + tax + Number(shipping || 0);


















///////new code without tax add on top of bill value
  const billValue = round2(rows.reduce((sum, row) => sum + row.lineTotal, 0));
  /* RSP is GST-inclusive, as on the deployed till: the customer pays the
     ticket price and the tax is backed OUT of it for the record, never added
     on top. 295 at 5% bills 295, of which 14.05 is tax and 280.95 taxable. */
  const tax = round2(rows.reduce((sum, row) => {
    const rate = Number(row.gst || 0);
    return sum + (row.lineTotal - row.lineTotal / (1 + rate / 100));
  }, 0));
  const taxableAmount = round2(billValue - tax);
  /* Final Net Amount rounds once to the nearest whole rupee (>= 0.50 up, < 0.50 down)
     without altering GST, taxable amount, discounts, or line totals. */
  const rawNetAmount = round2(billValue + Number(shipping || 0));
  const netAmount = roundRupee(rawNetAmount);




  /* ------------------------------------------------------------------
     LOYALTY POINTS.

     Three things, all of which stay at nothing unless the business has an
     active Loyalty Point master AND a named customer is on the bill: what
     they hold, how much of it this bill may take, and how many the cashier
     has chosen to spend.

     The server decides all of it again on save. This is the screen agreeing
     with the customer, not the authority on their balance - another counter
     may have spent the same points while this bill was being rung up, and
     that is refused there. See app/api/sell-pos/route.js.
     ------------------------------------------------------------------ */
  const [loyalty, setLoyalty] = useState(null);
  const [redeemPoints, setRedeemPoints] = useState(0);

  /* Clear any applied redemption immediately on business/customer switch so
     stale values from the previous customer can never leak while re-checking. */
  useEffect(() => {
    setRedeemPoints(0);
    setLoyalty(null);
  }, [business, customer]);

  useEffect(() => {
    if (!business || !canReadCustomer) { setLoyalty(null); return undefined; }

    let off = false;
    const qs = new URLSearchParams({
      business,
      customer: customer === 'walkin' ? '' : customer,
      amount: String(netAmount || 0),
    });
    if (saleDate) qs.set('date', saleDate);

    fetch('/api/loyalty?' + qs, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (off) return;
        setLoyalty(d && d.active ? d : null);
      })
      .catch(() => { if (!off) setLoyalty(null); });

    return () => { off = true; };
  }, [business, customer, netAmount, saleDate, canReadCustomer]);

  /* Eligible only when BOTH global loyalty is active AND the customer's
     Contact Type has loyaltyPointsApplicable enabled. */
  const loyaltyEligible = Boolean(
    canReadCustomer && loyalty && loyalty.active && loyalty.eligible === true && customer !== 'walkin'
  );

  /* A choice cannot outlive what allows it. Switching customer, emptying the
     bill or discounting it below the redemption minimum all change what may
     be spent, and a figure left over from the previous state would be refused
     on save with a message the cashier has no way to connect to what they
     did. Trimmed rather than cleared, so a smaller allowance keeps as much of
     the intent as it can. */
  const maxRedeem = loyaltyEligible ? Number(loyalty.allowedPoints || 0) : 0;
  useEffect(() => {
    if (!loyaltyEligible) {
      setRedeemPoints(0);
      return;
    }
    setRedeemPoints((current) => (current > maxRedeem ? maxRedeem : current));
  }, [loyaltyEligible, maxRedeem]);

  const redeemAmount = loyaltyEligible ? round2(redeemPoints * Number(loyalty.pointsToInr || 0)) : 0;
  /* what the customer actually hands over (negative = refund due on exchange) */
  const payableAfterPoints = round2(netAmount < 0 ? netAmount : Math.max(0, netAmount - redeemAmount));

  /* WHAT THIS BILL WILL EARN - shown before it is rung up, so the cashier can
     answer "how many will I get" without guessing.

     Uses the unrounded Taxable Amount (less any redeemed loyalty amount so
     spending points does not earn more of them) and rounds ONLY the final
     loyalty points result to the nearest whole number (>= 0.50 up, < 0.50 down). */
  const earnPreview = (() => {
    const earnBase = Math.max(0, Number(taxableAmount || 0) - redeemAmount);
    if (!loyaltyEligible || earnBase <= 0) return 0;
    /* the six-field master: one point per every purchaseAmountForOnePoint
       rupees. The percentage arithmetic below only serves a config saved
       before that master and never re-saved. */
    if (loyalty.perAmountModel) {
      const per = Number(loyalty.purchaseAmountForOnePoint || 0);
      return per > 0 ? Math.round(earnBase / per + Number.EPSILON) : 0;
    }
    const pct = Number(loyalty.earningPercentage || 0);
    if (pct <= 0) return 0;
    const min = Number(loyalty.minPurchaseAmount || 0);
    if (min > 0 && earnBase < min) return 0;
    const cap = Number(loyalty.maxRewardPoint || 0);
    const points = Math.round((earnBase * pct) / 100 + Number.EPSILON);
    return Math.max(0, cap > 0 ? Math.min(points, cap) : points);
  })();

  const balanceAfterBill = loyaltyEligible
    ? Math.max(0, Number(loyalty.balance || 0) - redeemPoints + earnPreview)
    : 0;

  /* WHATSAPP OTP BEFORE REDEEMING (user, 11-12-2026). When the scheme says
     "OTP Required = YES", the Redeem Pts box stays hidden behind a "Redeem
     with OTP" button: the cashier enters / confirms the customer's mobile,
     an OTP goes out on WhatsApp, and once the code is verified the box opens.
     The server checks the token again on save (app/api/sell-pos/route.js). */
  const [otpToken, setOtpToken] = useState('');
  const [otpVerifiedFor, setOtpVerifiedFor] = useState('');
  const [showOtp, setShowOtp] = useState(false);
  const [otpPhone, setOtpPhone] = useState('');
  const [otpRequestId, setOtpRequestId] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpMsg, setOtpMsg] = useState({ text: '', ok: false });

  /* a verification belongs to one customer on one business */
  useEffect(() => {
    setOtpToken('');
    setOtpVerifiedFor('');
    setShowOtp(false);
  }, [business, customer]);

  const otpRequired = Boolean(loyaltyEligible && loyalty?.otpRequired);
  const otpVerified = Boolean(otpToken && otpVerifiedFor === `${business}|${customer}`);
  const needsOtp = otpRequired && !otpVerified;

  function openOtp() {
    const record = selectedCustomer || customerOptions.find((option) => option.value === customer)?.customer;
    setOtpPhone(String(record?.billingMobile || '').replace(/\D/g, '').slice(-10));
    setOtpRequestId('');
    setOtpCode('');
    setOtpMsg({ text: '', ok: false });
    setShowOtp(true);
  }

  async function sendLoyaltyOtp() {
    setOtpBusy(true);
    setOtpMsg({ text: '', ok: false });
    try {
      const response = await fetch('/api/loyalty/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ business, customer, phone: otpPhone }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Could not send the OTP.');
      setOtpRequestId(data.requestId || '');
      setOtpCode('');
      setOtpMsg({ text: data.message || 'OTP sent on WhatsApp.', ok: true });
    } catch (error) {
      setOtpMsg({ text: error.message, ok: false });
    } finally {
      setOtpBusy(false);
    }
  }

  async function verifyLoyaltyOtp() {
    setOtpBusy(true);
    setOtpMsg({ text: '', ok: false });
    try {
      const response = await fetch('/api/loyalty/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ business, customer, requestId: otpRequestId, otp: otpCode }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Could not verify the OTP.');
      setOtpToken(data.token || '');
      setOtpVerifiedFor(`${business}|${customer}`);
      setShowOtp(false);
    } catch (error) {
      setOtpMsg({ text: error.message, ok: false });
    } finally {
      setOtpBusy(false);
    }
  }

  const timeStr = (() => {
    if (!now) return '';
    const hours24 = now.getHours();
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const suffix = hours24 < 12 ? 'AM' : 'PM';
    const hours12 = hours24 % 12 || 12;
    return `${hours12}:${minutes} ${suffix}`;
  })();

  async function submitPayment(paymentData) {
    /* ONE SAVE PER BILL (user, 22-10-2026): a second Submit click while the
       first is still saving made a second invoice. The ref locks at once
       (state alone updates too late for a quick double click); it is let go
       only on an error - on success the till leaves for the receipt. */
    if (submittingRef.current) return;
    const hasReturnLines = items.some((row) => row.isReturn);
    if (!items.length || (!hasReturnLines && !exchangeReturnId && netAmount <= 0)) {
      setMsg('Add an item before submitting payment.');
      return;
    }
    /* the same mandatory check as openPay(), again on submit (user,
       21-10-2026). The popup closes so the message is seen. */
    if (payBlockMsg) { setShowMultiplePay(false); setMsg(payBlockMsg); beep('err'); return; }
    const activeShipment = paymentData.shipmentDetails || shippingDetails;
    const shipCheck = validateShipmentInput(activeShipment);
    if (!shipCheck.ok) {
      setMsg(shipCheck.error);
      beep('err');
      return;
    }
    const shipTotals = computeShipmentTotals(activeShipment, { isInterstate });
    const shipAmtToSend = shipTotals.enabled
      ? shipTotals.totalAmount
      : (editId ? round2(Number(activeShipment?.legacyAmount || 0)) : 0);
    const shipDetailsToSend = shipTotals.enabled
      ? shipTotals
      : { ...DEFAULT_SHIPMENT_DETAILS, enabled: false };
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const paid = paymentData.payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
      const customerRecord = canReadCustomer
        ? (selectedCustomer || customerOptions.find((option) => option.value === customer)?.customer)
        : null;
      const submitItems = canReadSalesPerson
        ? items
        : items.map(({ salesPerson: _sp, ...rest }) => rest);
      const response = await fetch(editId ? `/api/sell-pos/${editId}` : '/api/sell-pos', {
        method: editId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          business, location, finYear,
          data: {
            date: saleDate, finYear,
            customerId: canReadCustomer && customer !== 'walkin' ? customer : null,
            customerContact: canReadCustomer ? (customerRecord?.billingMobile || '') : '',
            customerSnapshot: canReadCustomer && customer !== 'walkin' ? (customerRecord || null) : null,
            counterId: counter || null,
            billingType: payMode,
            exempted: 'NO',
            items: submitItems,
            payments: paymentData.payments,
            sellNote: paymentData.sellNote,
            staffNote: paymentData.staffNote,
            salesChannel: paymentData.salesChannel || '',
            shipping: shipAmtToSend,
            shippingDetails: shipDetailsToSend,
            totalAmount: netAmount,
            paid,
            exchangeInvoiceId: !editId && exchangeInvoiceId ? exchangeInvoiceId : undefined,
            exchangeReturnId: !editId && exchangeReturnId ? exchangeReturnId : undefined,
            exchangeReason: !editId && (isExchange || hasReturnLines) ? exchangeReason : undefined,
            /* the server re-reads the balance and the master and decides for itself; this is the request, not the ruling */
            loyaltyRedeemPoints: loyaltyEligible ? redeemPoints : 0,
            loyaltySchemeId: loyaltyEligible ? (loyalty?.schemeId || '') : '',
            loyaltyOtpToken: loyaltyEligible && redeemPoints > 0 ? otpToken : '',
          },
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to save POS invoice');
      /* billed - the refresh copy of this bill must not come back */
      try { if (draftKey) window.localStorage.removeItem(draftKey); } catch { /* nothing kept */ }
      setShippingDetails(emptyShipment());
      setShippingDraft(emptyShipment());
      setShippingDialogError('');
      setShowMultiplePay(false);
      /* straight to the receipt, ready to print (user, 12-10-2026); its
         Close button returns to the POS list as before */
      router.push(data.id ? '/admin/transaction/sell/pos/print/' + data.id : '/admin/transaction/sell/pos');
    } catch (error) {
      submittingRef.current = false;
      setSubmitting(false);
      setMsg(error.message);
    }
  }

  return (
    <div className="pos-till fixed inset-0 z-50 flex flex-col overflow-auto bg-white">
      {/* TOP AREA (user, 21-10-2026): the scanned item's photo moved out of
          the header into its own column on the right, spanning the header
          and the date / customer row, so it can be shown bigger.
          (user, 27-10-2026) the three rows spread evenly down the photo's
          height, so there is no empty gap under the Cash row - layout only */}
      <div className="flex items-stretch"><div className="flex min-w-0 flex-1 flex-col justify-evenly pb-2">
      <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-[13.5px]">{/* The till fills the screen and has no sidebar, so without this the only
          way out is the browser's own Back. It goes to the POS list - the
          screen whose ADD button opens this one - and carries the scope so the
          list lands on the same business, location and year. */}<button type="button" aria-label="Back to POS list" title="Back to POS list" className="flex h-8 w-9 items-center justify-center rounded border border-line bg-white text-ink hover:bg-pillgrey" onClick={() => router.push(`/admin/transaction/sell/pos?business=${business || ''}&location=${location || ''}&finYear=${finYear || ''}`)}><Icon name="back" size={16} /></button><span className="text-inkmuted">Business:</span><select className="f-input w-64 disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" value={business} disabled={isCompanyLocked} onChange={(e) => changeBusiness(e.target.value)}><option value="">Select business</option>{businesses.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><span className="text-inkmuted">Location:</span><select className="f-input w-64 disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" value={location} onChange={(e) => changeLocation(e.target.value)} disabled={!business || isLocationLocked}><option value="">Select location</option>{locations.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><span className="flex items-center gap-1.5 whitespace-nowrap text-cell">{timeStr}</span>{/* calculator sits beside the clock */}<div className="relative"><button type="button" aria-label="Calculator" title="Calculator" className={'flex h-8 w-9 items-center justify-center rounded ' + (showCalc ? 'bg-[#dbe6f7] text-brand' : 'bg-brand text-white')} onClick={() => setShowCalc((v) => !v)}><Icon name="calculator" size={15} /></button>{showCalc && <Calculator onClose={() => setShowCalc(false)} />}</div>{canReadMasterStockReport && (/* Main Reports, in a tab of its own so the bill in progress stays put */<button type="button" title="Main Reports - Master Stock Report" className="flex h-8 items-center gap-1.5 rounded bg-brand px-2.5 text-[12.5px] font-semibold text-white hover:opacity-90" onClick={() => window.open('/admin/report/master-stock-report', '_blank')}><Icon name="chart" size={14} /> Main Reports</button>)}{/* last bill number (user, 21-10-2026) */}<span className="flex h-8 items-center rounded border border-line bg-[#f3f4f6] px-2.5 text-[12.5px] font-semibold text-ink" title="Last bill number">Last Bill:&nbsp;<span className="text-brand">{lastBillNo || '-'}</span></span><span className="flex-1" />{/* The four buttons that sat after the Calculator - refresh, register,
          ledger and a chevron - are gone. They carried no onClick at all, so
          every one of them was a dead control: it looked pressable and did
          nothing. The Calculator above is the only one of the five that was
          ever wired, and it stays. */}</div>
      <div className={'grid grid-cols-1 gap-2 px-4 ' + ((canReadSalesPerson && canReadCustomer) ? 'md:grid-cols-[1fr_1fr_0.85fr_0.7fr]' : (canReadSalesPerson || canReadCustomer) ? 'md:grid-cols-[1fr_1fr_0.7fr]' : 'md:grid-cols-[1fr_0.7fr]')}><input className="f-input disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="date" value={saleDate} disabled={dateLocked} title={dateLocked ? 'Cashier cannot change the invoice date' : undefined} onChange={(e) => { if (!dateLocked) setSaleDate(e.target.value); }} />{canReadSalesPerson && <MultiSelect mode="single" options={salesPeople} value={salesPerson} placeholder="Sales Person" onChange={pickHeaderSalesPerson} />}{canReadCustomer && <div className="flex items-center gap-2"><div className="min-w-0 flex-1"><MultiSelect mode="single" options={customerOptions} value={customer} placeholder="Walk-in Customer / phone number" filterLocally={false} onSearch={setCustomerSearch} onChange={selectCustomer} /></div></div>}<input className="f-input" value={cashier} readOnly /></div>
      <div className="mt-2 grid grid-cols-1 items-center gap-2 px-4 md:grid-cols-[1fr_1.5fr_1fr_auto]"><select className="f-input" value={payMode} onChange={(e) => setPayMode(e.target.value)}>{PAYMENT_MODES.map((mode) => <option key={mode}>{mode}</option>)}</select><div className="relative"><input ref={scanRef} data-scan-target="" className="f-input" placeholder="Scan barcode, or type a product name / SKU" value={code} /* typed in CAPITALS (user, 26-10-2026) - the screen only showed capitals, the value stayed as typed */ onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => { if (['Enter', 'F9', 'Tab'].includes(e.key)) { e.preventDefault(); scan(); } }} />{scanBusy && <span className="absolute right-2 top-2 text-[11px] text-inkmuted">checking...</span>}{itemSuggestions.length > 0 && <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-auto rounded border border-line bg-white shadow-lg">{itemSuggestions.map((item) => <button type="button" key={item._id} className="flex w-full items-center gap-2 border-b border-line px-3 py-2 text-left text-[12px] hover:bg-[#f4f7fb]" onClick={() => addBarcodeItem(item)}><ProductImage src={item.productImageUrl} alt={item.itemId || item.itemCode} size={44} /><span className="min-w-0 flex-1"><b className="block truncate">{item.itemId || item.description || item.itemCode}</b><span className="text-inkmuted">{item.barcodeNo} · RSP {money(item.rsp)}{item.availableQty ? ' · ' + item.availableQty + ' ' + (item.uom || '') + ' avail' : ''}</span></span></button>)}</div>}</div><select className="f-input disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" value={counter} disabled={counterLocked} title={counterLocked ? 'Your assigned cash counter' : undefined} onChange={(e) => setCounter(e.target.value)}><option value="">Select Cash Counter</option>{counterChoices.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><div className="flex items-center gap-3 whitespace-nowrap"><button type="button" className="btn bg-danger px-2 py-1 text-white disabled:opacity-50" title={!canPosReturn ? 'Requires POS Return permission' : (editId ? 'Return or exchange items from this invoice' : 'Process a customer return against a previous bill')} disabled={permsReady && !canPosReturn} onClick={() => { if (!canPosReturn) { setMsg('You do not have permission to process POS returns.'); beep('err'); return; } if (editId) { setReturnModalExchangeHint(false); setShowReturnModal(true); return; } const activeCode = activeRow !== null ? (items[activeRow]?.barcodeNo || '') : ''; const qs = new URLSearchParams({ business: business || '', location: location || '', finYear: finYear || '' }); if (customer && customer !== 'walkin') qs.set('customer', customer); if (activeCode) qs.set('barcode', activeCode); const w = window.open(`/admin/transaction/sell/pos-return/add?${qs}`, '_blank'); if (w) { try { w.opener = null; } catch { /* cross-origin */ } } }}><Icon name="undo" size={13} /> Return / Refund</button><label className={'flex items-center gap-1 ' + (permsReady && !canPosReturn ? 'cursor-not-allowed opacity-50' : 'cursor-pointer')} title={!canPosReturn ? 'Requires POS Return permission' : (editId ? 'Return an item from this invoice and start a new exchange sale' : 'Take goods back against a previous bill')}><input type="checkbox" disabled={permsReady && !canPosReturn} checked={isExchange} onChange={(e) => { if (!canPosReturn) { setMsg('You do not have permission to process POS returns / exchanges.'); beep('err'); return; } if (editId) { setReturnModalExchangeHint(true); setShowReturnModal(true); return; } setIsExchange(e.target.checked); setExchangeScanMode('return'); setExchangePick(null); if (!e.target.checked && !items.some((r) => r.isReturn)) { setExchangeInvoiceId(''); setExchangeParentNo(''); setExchangeReturnId(''); setExchangeReturnNo(''); } }} /> Exchange</label></div></div>
      </div>{selectedProduct && <div className="flex shrink-0 flex-col items-center justify-center gap-1 border-l border-line px-4 py-2"><ProductImage src={selectedProduct.image} alt={selectedProduct.name} size={170} width={300} onOpen={() => setPreviewImage({ src: selectedProduct.image, alt: selectedProduct.name })} /><span className="max-w-[300px] truncate text-[12px] font-semibold">{selectedProduct.barcode || selectedProduct.code}</span></div>}</div>
      {/* The customer summary strip that used to sit here - name, contact id,
          phone, Bills / Spent / Last, and an expandable purchase history - has
          been taken out at the counter's request. Picking a customer now only
          fills the picker above.

          CustomerProfilePanel itself is untouched and still used elsewhere;
          removing the render also stops the /api/customer/<id>/history call it
          made on every customer change, which is why the row used to sit on
          "Loading history..." for a moment. */}
      {previewImage && <div className={'fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-6' + (previewImage.hover ? ' pointer-events-none' : '')} onClick={() => setPreviewImage(null)}><div className="relative max-h-[70vh] max-w-2xl rounded bg-white p-2 shadow-2xl" onClick={(e) => e.stopPropagation()}>{!previewImage.hover && <button type="button" aria-label="Close image preview" className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white" onClick={() => setPreviewImage(null)}><Icon name="x" size={16} /></button>}<FallbackImg src={previewImage.src} alt={previewImage.alt} className="max-h-[65vh] max-w-[60vw] object-contain" /></div></div>}
      {editId && (
        <div className="mx-4 mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-[#bfd7ff] bg-[#eef5ff] px-3 py-2 text-[12.5px] text-ink">
          <div>
            <b>Editing Invoice {editMeta?.invoiceNo || editId}</b>
            <span className="ml-2 text-inkmuted">Only prices, discounts &amp; notes save directly. Click <b>Return / Refund</b> or <b>Exchange</b> above to process product returns cleanly.</span>
            {editMeta?.returns?.length > 0 && (
              <span className="ml-2 font-medium text-[#92400e]">
                · Returns: {editMeta.returns.map((r) => `${r.invoiceNo} (${money(r.refundAmount)})`).join(', ')}
              </span>
            )}
          </div>
          {canPosReturn && (
            <div className="flex items-center gap-2">
              <button type="button" className="btn h-7 bg-danger px-2 text-[12px] text-white" onClick={() => { setReturnModalExchangeHint(false); setShowReturnModal(true); }}>
                <Icon name="undo" size={12} /> Process Return
              </button>
              <button type="button" className="btn h-7 bg-[#2563a9] px-2 text-[12px] text-white" onClick={() => { setReturnModalExchangeHint(true); setShowReturnModal(true); }}>
                <Icon name="shuffle" size={12} /> Exchange Item
              </button>
            </div>
          )}
        </div>
      )}
      {!editId && (isExchange || exchangeReturnId) && (exchangeParentNo || exchangeReturnNo) && (
        <div className="mx-4 mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-[#fde68a] bg-[#fffbeb] px-3 py-2 text-[12.5px] text-[#92400e]">
          <div>
            <b>Exchange Mode</b>
            {exchangeParentNo && <span> · Returning from <b>{exchangeParentNo}</b></span>}
            {exchangeReturnNo && <span> · Credit Note <b>{exchangeReturnNo}</b></span>}
            {!exchangeReturnId && exchangeInvoiceId && (
              <span className="ml-2 font-semibold">
                {exchangeScanMode === 'return'
                  ? '· Scan the returned barcode from this bill'
                  : '· Scanning new / replacement items'}
              </span>
            )}
          </div>
          {!exchangeReturnId && exchangeInvoiceId && isExchange && (
            <div className="flex items-center gap-2">
              {exchangeScanMode === 'return' ? (
                <button
                  type="button"
                  className="btn h-7 bg-[#2563a9] px-2.5 text-[12px] text-white"
                  onClick={() => { setExchangeScanMode('sale'); scanRef.current?.focus(); }}
                >
                  Scan Replacement Item
                </button>
              ) : (
                <button
                  type="button"
                  className="btn h-7 bg-danger px-2.5 text-[12px] text-white"
                  onClick={() => { setExchangeScanMode('return'); scanRef.current?.focus(); }}
                >
                  + Return Another Item
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {msg && <div className="mx-4 mt-2 flash flash-err whitespace-pre-line">{msg}</div>}
      <div className="mt-3 flex-1 overflow-x-auto px-4"><table className="dt"><thead><tr>{['Sl. No.', 'Stock', 'Barcode', 'Print Description', 'Item Code', 'HSN', 'GST%', 'Qty', 'RSP Price', ...(canDiscount ? ['Disc %', 'Disc Amt'] : []), 'Net Amount', ...(canReadSalesPerson ? ['Sales Person'] : []), 'Image', ''].map((heading) => <th key={heading} className={'!whitespace-normal !leading-tight' + (heading === 'Sl. No.' ? ' !w-12 !px-1.5 !text-center' : '') + (heading === 'Print Description' ? ' !w-[250px]' : '') + (heading === 'Qty' ? ' !w-[180px]' : '')}>{heading}</th>)}</tr></thead><tbody>{rows.length === 0 ? <tr><td colSpan={canDiscount ? (canReadSalesPerson ? 15 : 14) : (canReadSalesPerson ? 13 : 12)} className="dt-empty">No Items Added</td></tr> : rows.map((row, index) => <tr key={`${row.itemId}-${index}`} className={'cursor-pointer ' + (index === activeRow ? '!bg-[#ffe08a] outline outline-2 -outline-offset-2 outline-[#e0a800]' : '!bg-[#FFF3CD]')} onClick={() => { setSelectedProduct(row); setActiveRow(index); }}><td className={'!w-12 !px-1.5 !text-center'}>{index + 1}</td><td>{/* ONE STOCK COLUMN, two ticks. They were two columns headed Stock Issue and Stock Addition, which read as two unrelated settings when they are one question with two answers - and the pair is already exclusive, so ticking Add clears Issue. Nothing about that changed here; this is the same two checkboxes and the same handler under one heading. The click guard moves to the wrapper so it still covers both, and now the labels too - a label click must tick the box, not select the row behind it. */}<span className="flex items-center justify-center gap-3" onClick={(e) => e.stopPropagation()}><label className={'flex items-center gap-1 leading-none ' + (stockAdjustable(row) ? 'cursor-pointer' : 'cursor-not-allowed opacity-40')} title={row.isReturn ? 'Exchange item - stock is locked' : !canAdjustStock ? 'Stock adjustment requires Adjust Stock permission' : undefined}><input type="checkbox" disabled={!stockAdjustable(row)} checked={!!row.stockIssue} onChange={(e) => setStockFlag(index, 'stockIssue', e.target.checked)} /></label><button type="button" className={'-ml-2 inline-flex items-center text-danger ' + (stockAdjustable(row) ? 'cursor-pointer' : 'cursor-not-allowed opacity-40')} disabled={!stockAdjustable(row) || row.isReturn || Number(row.qty || 0) <= 0.25} title="Subtract 0.25 from Qty" aria-label="Subtract 0.25 from quantity" onClick={() => { const next = roundStepQty(Number(row.qty || 0) - 0.25, 2); const val = (next < 0.25 ? 0.25 : next).toFixed(2); updateItem(index, 'qty', val); reportStockPress(row, row.qty, val); }}><Icon name="minus" size={14} stroke={2.5} /></button><label className={'flex items-center gap-1 leading-none ' + (stockAdjustable(row) ? 'cursor-pointer' : 'cursor-not-allowed opacity-40')} title={row.isReturn ? 'Exchange item - stock is locked' : !canAdjustStock ? 'Stock adjustment requires Adjust Stock permission' : undefined}><input type="checkbox" disabled={!stockAdjustable(row)} checked={!!row.stockAddition} onChange={(e) => setStockFlag(index, 'stockAddition', e.target.checked)} /></label><button type="button" className={'-ml-2 inline-flex items-center text-okgreen ' + (stockAdjustable(row) ? 'cursor-pointer' : 'cursor-not-allowed opacity-40')} disabled={!stockAdjustable(row) || row.isReturn} title="Add 0.25 to Qty" aria-label="Add 0.25 to quantity" onClick={() => { const val = roundStepQty(Number(row.qty || 0) + 0.25, 2).toFixed(2); updateItem(index, 'qty', val); reportStockPress(row, row.qty, val); }}><Icon name="plus" size={14} stroke={2.5} /></button></span></td><td className={row.isReturn ? '!text-danger font-semibold' : undefined}>{row.barcode || row.barcodeNo || '-'}{row.isReturn && <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-wide">Return</span>}</td><td>{row.description || row.printDescription || row.name || '-'}</td><td>{row.itemCode || (row.code && row.code !== (row.description || row.printDescription || row.name || '') ? row.code : '') || '-'}</td><td>{row.hsn}</td><td>{gstPct(row.gst)}</td><td>{(() => { const cfg = posQtyConfig(row); const closing = row.closing; const known = closing !== undefined && closing !== null; const numQty = Number(row.qty || 0); const over = !row.isReturn && known && numQty > Number(closing); const atMin = numQty <= cfg.min; return (<div className="flex flex-col items-center gap-1" onClick={(e) => e.stopPropagation()}><div className="flex items-center justify-center gap-1"><button type="button" aria-label="Decrease quantity" title={atMin ? `Minimum quantity is ${cfg.min} ${cfg.unit}` : `Decrease by ${cfg.step} ${cfg.unit}`} className="inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded border border-[#dc2626] bg-[#dc2626] text-[15px] font-bold leading-none text-white transition-colors hover:border-[#b91c1c] hover:bg-[#b91c1c] active:bg-[#991b1b] focus:outline-none focus:ring-2 focus:ring-red-400 disabled:cursor-not-allowed disabled:border-[#f87171] disabled:bg-[#f87171] disabled:opacity-60" disabled={atMin || (Boolean(row.isReturn) && !posQtyConfig(row).allowDecimal && Number(row.closing || 0) <= 1)} onClick={() => updateItem(index, 'qty', stepPosQty(row.qty, -1, row))}>−</button><input data-qty-row={index} disabled={Boolean(row.isReturn) && !posQtyConfig(row).allowDecimal && Number(row.closing || 0) <= 1} title={row.isReturn ? 'Exchange return quantity (max ' + (row.closing || 1) + ')' : undefined} className={'f-input w-16 text-center disabled:cursor-not-allowed disabled:bg-[#f3f4f6]' + (over ? ' border-[#d97706] bg-[#fffbeb] font-semibold text-[#92400e]' : '')} /* MTR lines take decimals - 0.25, 0.50, 12.75; a text box with the decimal keypad, filtered below */ type={cfg.allowDecimal ? 'text' : 'number'} inputMode={cfg.allowDecimal ? 'decimal' : undefined} min={String(cfg.min)} step={String(cfg.step)} value={row.qty} onWheel={(e) => e.currentTarget.blur()} onFocus={(e) => e.target.select()} onBlur={() => { if (String(row.qty ?? '').trim() === '' || !(Number(row.qty) > 0)) updateItem(index, 'qty', fallbackPosQty(row)); }} /* Enter finishes the quantity and hands the cursor back to the scan box for the next barcode. A box left empty falls back to 1 so a line cannot bill at zero. */ onKeyDown={(e) => { if (e.key !== 'Enter') return; e.preventDefault(); if (String(row.qty ?? '').trim() === '' || !(Number(row.qty) > 0)) updateItem(index, 'qty', fallbackPosQty(row)); scanRef.current?.focus(); }} /* Manual entry allows any positive qty (including > closing ERP stock for physically verified stock) without negative values. */ onChange={(e) => { const v = e.target.value; if (cfg.allowDecimal) { if (/^\d*\.?\d{0,2}$/.test(v)) updateItem(index, 'qty', v.startsWith('.') ? '0' + v : v); return; } updateItem(index, 'qty', v === '' ? '' : (Number(v) < 1 ? 1 : v)); }} /><button type="button" aria-label="Increase quantity" title={`Increase by ${cfg.step} ${cfg.unit}`} className="inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded border border-[#16a34a] bg-[#16a34a] text-[15px] font-bold leading-none text-white transition-colors hover:border-[#15803d] hover:bg-[#15803d] active:bg-[#166534] focus:outline-none focus:ring-2 focus:ring-green-400 disabled:cursor-not-allowed disabled:opacity-50" disabled={Boolean(row.isReturn) && (Number(row.qty || 0) >= Number(row.closing || 1) || (!posQtyConfig(row).allowDecimal && Number(row.closing || 0) <= 1))} onClick={() => updateItem(index, 'qty', stepPosQty(row.qty, 1, row))}>+</button></div><span className="text-[11px] text-inkmuted">{known ? (row.isReturn ? `Returnable: ${closing} ` : `Closing: ${closing} `) : ''}{cfg.unit}</span>{over && (<span role="status" className="max-w-[175px] rounded bg-[#fef3c7] px-1.5 py-0.5 text-center text-[10px] font-medium leading-tight text-[#92400e]">⚠ Billing quantity exceeds ERP closing stock. Please verify physical stock.</span>)}</div>); })()}</td><td><input className="f-input w-full min-w-0 disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="number" min="0" step="1" disabled={!!row.isReturn} title={row.isReturn ? 'Exchange item - RSP price is locked' : undefined} value={row.rsp === '' ? '' : Math.trunc(Number(row.rsp || 0))} onWheel={(e) => e.currentTarget.blur()} /* whole rupees - anything after the point is dropped as it is typed */ onChange={(e) => { const v = e.target.value; updateItem(index, 'rsp', v === '' ? '' : Math.max(0, Math.trunc(Number(v)))); }} /></td>{canDiscount && (<><td><input className="f-input w-full min-w-0 disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="number" min="0" max="100" step="0.01" disabled={!!row.isReturn} title={row.isReturn ? 'Exchange item - discount is locked' : 'Discount % - decimals allowed, Disc Amt calculates automatically'} value={row.discountPctDisplay ?? ''} onWheel={(e) => e.currentTarget.blur()} /* the raw text is kept so "15." and "15.03" survive typing; the 0-100 clamp lives in the row math */ onChange={(e) => { const v = e.target.value; if (v !== '' && !/^\d*\.?\d{0,2}$/.test(v)) return; updateItem(index, 'discountAmt', ''); updateItem(index, 'discountPct', v === '' ? '' : (Number(v) > 100 ? '100' : v)); }} /></td><td><input className="f-input w-full min-w-0 disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="number" min="0" step="0.01" disabled={!!row.isReturn} title={row.isReturn ? 'Exchange item - discount is locked' : 'Discount amount in rupees - Disc % calculates automatically'} value={row.discountAmt !== '' && row.discountAmt != null ? row.discountAmt : (row.discountAmount ?? '')} onWheel={(e) => e.currentTarget.blur()} /* the last box typed wins: an amount here is the line discount and the % box shows the matching percentage */ onChange={(e) => { const v = e.target.value; if (v !== '' && !/^\d*\.?\d{0,2}$/.test(v)) return; const gross = Number(row.rsp || 0) * Number(row.qty || 0); const amt = v === '' ? 0 : Math.max(0, Number(v) || 0); const eff = gross > 0 ? Math.min(amt, gross) : amt; updateItem(index, 'discountAmt', v); updateItem(index, 'discountPct', v === '' ? '' : (gross > 0 ? Math.min(100, (eff / gross) * 100) : 0)); }} /></td></>)}<td className={row.isReturn ? '!text-danger font-semibold' : undefined}>{money(row.lineTotal)}</td>{canReadSalesPerson && <td><select className="f-input min-w-35" value={row.salesPerson || ''} onChange={(e) => { updateItem(index, 'salesPerson', e.target.value); /* the row's pick shows at the top too (user, 21-10-2026) */ if (e.target.value) setSalesPerson(e.target.value); }}><option value="">Select...</option>{salesPeople.map((person) => <option key={person.value} value={person.value}>{person.label}</option>)}</select></td>}<td onMouseEnter={() => row.image && setPreviewImage({ src: row.image, alt: row.name, hover: true })} onMouseLeave={() => setPreviewImage((p) => (p && p.hover ? null : p))}><ProductImage src={row.image} alt={row.name} size={56} onOpen={() => { setSelectedProduct(row); setPreviewImage({ src: row.image, alt: row.name, hover: false }); }} /></td><td><button type="button" className="act-btn bg-danger" onClick={(e) => { e.stopPropagation(); const nextItems = items.filter((_, itemIndex) => itemIndex !== index); setItems(nextItems); if (row.isReturn && !nextItems.some((r) => r.isReturn) && !exchangeReturnId) { setExchangeInvoiceId(''); setExchangeParentNo(''); setExchangeScanMode('return'); } setActiveRow((a) => (a === null || a === index ? null : a > index ? a - 1 : a)); if (selectedProduct?.itemId === row.itemId) setSelectedProduct(null); }}><Icon name="x" size={12} /></button></td></tr>)}</tbody></table></div>
      
      <div className="border-t border-line px-4 pt-2">{/* TWO SIDES: the bill totals and the discount / shipping boxes on the LEFT, loyalty on the RIGHT */}<div className="flex flex-col gap-4 md:flex-row md:items-start"><div className="min-w-0 flex-1"><div className="grid grid-cols-2 gap-2 text-[13px] md:grid-cols-6"><div><div className="text-cell">Qty</div><div>{qty}{rows.length > 0 && <span className="ml-2 text-[12px] text-inkmuted">(Pcs {qtyPc} · Mtrs {qtyMtr})</span>}</div></div><div><div className="text-cell">Bill Value</div><div>{money(rows.reduce((sum, row) => sum + (row.isReturn ? -1 : 1) * Number(row.rsp || 0) * Number(row.qty || 0), 0))}</div></div><div><div className="text-cell">Total Discount</div><div>{money(rows.reduce((sum, row) => sum + row.discountAmount, 0))}</div></div><div><div className="text-cell">Sub Total</div><div>{money(billValue)}</div></div>
      
      
      {/* sagar */}
      {/* <div><div className="text-cell">Tax</div><div>{money(tax)}</div></div> */}
      
      {/* new code without tax add on top of bill value */}
      <div><div className="text-cell">Taxable Amt</div><div>{money(taxableAmount)}</div><div className="text-[11px] text-danger">Tax: {money(tax)} (inclusive)</div></div>
      
      <div><div className="text-cell">Net Amount</div><div className="font-bold text-danger">{money(netAmount)}</div></div></div><div className="mt-2 grid grid-cols-2 gap-2 text-[13px] md:grid-cols-6">{canDiscount && (<><div><div className="text-cell">Line Wise Discount %</div><input className="f-input disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="number" min="0" max="100" step="0.01" disabled={discountLocked} title={discountLocked ? 'Discount requires an authorized role' : undefined} value={lineDiscPct} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => applyLineDiscountPct(e.target.value)} /></div><div><div className="text-cell">Line Wise Discount Amt</div><input className="f-input disabled:cursor-not-allowed disabled:bg-[#f3f4f6]" type="number" min="0" step="0.01" disabled={discountLocked} title={discountLocked ? 'Discount requires an authorized role' : undefined} value={lineDiscAmt} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => applyLineDiscountAmt(e.target.value)} /></div></>)}<div className="flex flex-col justify-center"><div className="flex items-center gap-2"><span className="text-cell">Shipping</span><button type="button" className="font-semibold text-brand underline" onClick={() => {
  setShippingDialogError('');
  if (isShipmentEnabled(shippingDetails.enabled)) {
    setShippingDraft({
      ...emptyShipment(),
      ...shippingDetails,
      enabled: true,
      amountInput: shippingDetails.amountInput !== undefined
        ? shippingDetails.amountInput
        : (shippingDetails.amount ? String(shippingDetails.amount) : ''),
      legacyAmount: 0,
    });
  } else {
    setShippingDraft(emptyShipment());
  }
  setShowShipping(true);
}}>( + ) ₹{Number(shipping || 0).toFixed(2)}</button></div>{computedShipping.enabled && computedShipping.totalAmount > 0 && <div className="text-[11px] text-inkmuted">{providerDisplayLabel(computedShipping)}: Base ₹{computedShipping.taxableAmount.toFixed(2)} + GST ₹{computedShipping.totalGst.toFixed(2)}</div>}</div></div></div><div className="shrink-0 md:w-[420px]">{/* LOYALTY, on the right-hand side of the footer, beside the bill
              totals rather than in a row beneath them.

              Renders only where loyalty is switched on for the business, so a
              till that has never configured it looks exactly as it did. */}
          {loyalty && canReadCustomer && (
            <div className="text-[12.5px] md:text-right">
              {customer === 'walkin' ? (
                /* Nobody to credit. Said plainly rather than hidden, so the
                   cashier knows the points are there to be had if they name
                   the customer before taking the money. */
                <span className="text-inkmuted">Select a customer to earn or redeem points.</span>
              ) : !loyaltyEligible ? (
                <div className="inline-flex items-center gap-1.5 rounded-md border border-[#f8cfcc] bg-[#fdeeed] px-2.5 py-1 text-[12px] font-semibold text-[#c5302a]">
                  <Icon name="x" size={13} stroke={2.2} />
                  <span>{loyalty.reason || 'Loyalty Points Not Applicable for This Customer Type'}</span>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-0.5">
                    <span className="text-inkmuted">
                      {loyalty.name} - Balance: <b className="text-ink">{loyalty.balance} pts</b>
                      {Number(loyalty.balanceValue || 0) > 0 && ' (' + money(loyalty.balanceValue) + ')'}
                    </span>
                    {/* available now vs pending - under "Redeem From Next
                        Day" today's earnings sit out of the redeemable figure
                        until the business's next day */}
                    {loyalty.redeemablePoints != null && Number(loyalty.redeemablePoints) !== Number(loyalty.balance) && (
                      <span className="text-inkmuted">
                        Redeemable: <b className="text-ink">{loyalty.redeemablePoints} pts</b>
                      </span>
                    )}
                    {Number(loyalty.todayLockedPoints || 0) > 0 && (
                      <span className="text-warnyellow">
                        {loyalty.todayLockedPoints} pts pending - available from tomorrow
                      </span>
                    )}
                    {earnPreview > 0 && (
                      <span className="text-okgreen">Earns {earnPreview} pts on this bill</span>
                    )}
                    {/* the sum spelled out, so the closing figure can be
                        checked rather than taken on trust */}
                    <span className="text-inkmuted">
                      After bill: {loyalty.balance}
                      {redeemPoints > 0 && ' - ' + redeemPoints}
                      {earnPreview > 0 && ' + ' + earnPreview}
                      {' = '}<b className="text-ink">{balanceAfterBill} pts</b>
                    </span>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center justify-end gap-2">
                    {needsOtp && Number(loyalty.balance || 0) > 0 ? (
                      <>
                        <span className="text-inkmuted">OTP verification required to redeem</span>
                        <button
                          type="button"
                          className="btn h-7 bg-[#25d366] px-2.5 text-[12px] font-semibold text-white"
                          onClick={openOtp}
                        >
                          Redeem with OTP
                        </button>
                      </>
                    ) : maxRedeem > 0 ? (
                      <>
                        {otpRequired && otpVerified && (
                          <span className="rounded bg-[#e7f6ec] px-1.5 py-0.5 text-[11px] font-semibold text-okgreen">OTP verified</span>
                        )}
                        <span className="text-cell">Redeem Pts</span>
                        <input
                          className="f-input h-7 w-20 py-0 text-center"
                          type="number"
                          min="0"
                          max={maxRedeem}
                          value={redeemPoints || ''}
                          onWheel={(e) => e.currentTarget.blur()}
                          /* clamped here as well as with max=, which only
                             limits the spinner - typing or pasting walks
                             straight past it */
                          onChange={(e) => {
                            const v = Math.floor(Number(e.target.value) || 0);
                            setRedeemPoints(Math.min(maxRedeem, Math.max(0, v)));
                          }}
                        />
                        {redeemAmount > 0 && (
                          <span className="font-semibold text-okgreen">- {money(redeemAmount)}</span>
                        )}
                        <span className="text-inkmuted">(max {maxRedeem})</span>
                        <button
                          type="button"
                          className="btn h-7 px-2 text-[12px]"
                          onClick={() => setRedeemPoints(maxRedeem)}
                        >
                          Use all
                        </button>
                      </>
                    ) : (
                      <span className="text-inkmuted">{loyalty.reason || 'Nothing to redeem on this bill.'}</span>
                    )}
                  </div>
                </>
              )}
            </div>
          )}</div></div></div>
      <div className="mt-2 flex flex-wrap items-center gap-3 bg-[#eef1f7] px-4 py-3"><button type="button" className="btn bg-[#17a2b8] text-white disabled:opacity-50" disabled={holding} onClick={holdBill}><Icon name="register" size={14} /> {holding ? 'Holding...' : 'Hold'}</button><button type="button" className="btn bg-[#6b7280] text-white disabled:opacity-50" disabled={!holds.length} onClick={() => setShowHolds(true)}><Icon name="register" size={14} /> Held ({holds.length})</button><button type="button" className="btn bg-[#2563a9] text-white" onClick={openPay}><Icon name="register" size={14} /> Multiple Pay</button><span className="text-[15px] font-bold">{payableAfterPoints < 0 ? 'Refund Due: ' : 'Total Payable: '}<span className={payableAfterPoints < 0 ? 'text-danger' : 'text-okgreen'}>{money(payableAfterPoints < 0 ? Math.abs(payableAfterPoints) : payableAfterPoints)}</span>{redeemAmount > 0 && <span className="ml-2 text-[12px] font-normal text-inkmuted">(net {money(netAmount)} - loyalty {money(redeemAmount)})</span>}</span><button type="button" className="btn bg-[#f2a19b] text-white" onClick={clearTill}><Icon name="x" size={14} /> Clear Screen</button><span className="flex-1" /><button type="button" className="btn btn-primary" onClick={() => router.push('/admin/transaction/sell/pos')}>Recent Transactions</button></div>
      {showOtp && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" onClick={() => !otpBusy && setShowOtp(false)}>
          <div className="w-full max-w-sm rounded-lg bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-ink">Redeem Loyalty Points - WhatsApp OTP</h3>
              <button type="button" aria-label="Close" className="text-inkmuted" disabled={otpBusy} onClick={() => setShowOtp(false)}>
                <Icon name="x" size={16} />
              </button>
            </div>
            <label className="mb-1 block text-[12px] font-semibold text-inkmuted">Customer mobile number</label>
            <div className="flex gap-2">
              <input
                className="f-input flex-1"
                inputMode="numeric"
                maxLength={10}
                placeholder="10-digit mobile number"
                value={otpPhone}
                disabled={otpBusy}
                onChange={(e) => setOtpPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              />
              <button
                type="button"
                className="btn bg-[#25d366] font-semibold text-white disabled:opacity-50"
                disabled={otpBusy || otpPhone.length !== 10}
                onClick={sendLoyaltyOtp}
              >
                {otpRequestId ? 'Resend OTP' : 'Send OTP'}
              </button>
            </div>
            {otpRequestId && (
              <>
                <label className="mb-1 mt-3 block text-[12px] font-semibold text-inkmuted">Enter the 6-digit OTP</label>
                <div className="flex gap-2">
                  <input
                    className="f-input flex-1 text-center tracking-[0.4em]"
                    inputMode="numeric"
                    maxLength={6}
                    autoFocus
                    value={otpCode}
                    disabled={otpBusy}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    onKeyDown={(e) => { if (e.key === 'Enter' && otpCode.length === 6) verifyLoyaltyOtp(); }}
                  />
                  <button
                    type="button"
                    className="btn btn-primary disabled:opacity-50"
                    disabled={otpBusy || otpCode.length !== 6}
                    onClick={verifyLoyaltyOtp}
                  >
                    Verify
                  </button>
                </div>
              </>
            )}
            {otpBusy && <div className="mt-3 text-[12px] text-inkmuted">Please wait...</div>}
            {otpMsg.text && (
              <div className={'mt-3 rounded px-2.5 py-1.5 text-[12px] font-semibold ' + (otpMsg.ok ? 'bg-[#e7f6ec] text-okgreen' : 'bg-[#fdeeed] text-[#c5302a]')}>
                {otpMsg.text}
              </div>
            )}
          </div>
        </div>
      )}
      {showMultiplePay && <MultiplePayDialog totalItems={qty} /* WHAT IS LEFT TO COLLECT, not the value of the goods. Redeemed points are a payment the server adds on top of whatever is taken here (see app/api/sell-pos/route.js), so handing this the full figure would have the cashier collect 1000 in cash on a 1000 bill already part-settled by 300 points - and the customer would pay 1300. */ totalPayable={payableAfterPoints} productPayable={roundRupee(billValue)} billingType={payMode} showShipmentControls shipmentDetails={shippingDetails} onShipmentChange={setShippingDetails} isInterstate={isInterstate} initialPayments={editId ? (editMeta?.payments || []) : []} initialSellNote={editId ? (editMeta?.sellNote || '') : ''} initialStaffNote={editId ? (editMeta?.staffNote || '') : ''} initialSalesChannel={editId ? (editMeta?.salesChannel || '') : ''} onClose={() => setShowMultiplePay(false)} onSubmit={submitPayment} saving={submitting} />}

      {showReturnModal && editId && (
        <PosInvoiceReturnModal
          invoiceId={editId}
          business={business}
          location={location}
          finYear={finYear}
          initialBarcode={activeRow !== null ? (items[activeRow]?.barcodeNo || items[activeRow]?.barcode || '') : ''}
          startAsExchange={returnModalExchangeHint}
          onClose={() => setShowReturnModal(false)}
          onReturnCompleted={(result) => {
            reloadEditMeta(editId);
            setMsg(`Return processed: Credit Note ${result.invoiceNo} (${money(result.refundAmount)}). Stock restored.`);
          }}
          onStartExchange={({ invoice, selectedLines, reason }) => {
            setShowReturnModal(false);
            setEditMeta(null);
            setIsExchange(true);
            setExchangeInvoiceId(invoice._id);
            setExchangeParentNo(invoice.invoiceNo || '');
            setExchangeReturnId('');
            setExchangeReturnNo('');
            setExchangeReason(reason || 'Exchange');
            setSaleDate(todayYmd());
            const nextReturnItems = selectedLines.map((l) => ({
              itemId: l.itemId || l.barcodeNo,
              barcodeNo: l.barcodeNo,
              barcode: l.barcodeNo,
              code: l.itemCode || '',
              itemCode: l.itemCode || '',
              name: l.itemName || l.description || l.itemCode || '',
              itemName: l.itemName || '',
              description: l.description || l.itemName || '',
              hsn: l.hsn || '',
              gst: Number(l.gst || 0),
              uom: l.uom || '',
              uomType: l.uomType || '',
              qty: Number(l.returnQty),
              closing: Number(l.availableQty ?? l.soldQty ?? l.returnQty),
              rsp: Number(l.rsp ?? l.rate ?? 0),
              rate: Number(l.rate ?? l.rsp ?? 0),
              discountPct: Number(l.discountPct || 0),
              discountAmt: l.discountAmt || '',
              salesPerson: canReadSalesPerson ? (l.salesPerson || salesPerson || '') : '',
              image: l.image || '',
              isReturn: true,
            }));
            scannedRef.current = [];
            setItems(nextReturnItems);
            setActiveRow(null);
            setSelectedProduct(nextReturnItems[0] || null);
            const qs = new URLSearchParams({
              business: business || '',
              location: location || '',
              finYear: finYear || '',
            });
            router.replace(`/admin/pos/add?${qs}`);
            setMsg(`Exchange started for ${invoice.invoiceNo}. Scan new replacement products and submit payment to save the new exchange invoice.`);
            scanRef.current?.focus();
          }}
        />
      )}

      {/* Add Shipping Charge. Save commits the draft onto the bill; closing or
          clicking the backdrop leaves the previous charge untouched. */}
      {/* Which past sale is this piece coming back from? Opened by scanning in
          exchange mode; picking a row runs the return scan against that sale. */}
      {exchangePick && (
        <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/40 p-4 pt-20" onClick={() => setExchangePick(null)}>
          <div className="w-full max-w-3xl rounded-lg bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="text-[15px] font-semibold">Recent sales of {exchangePick.code}</h2>
              <button type="button" aria-label="Close" className="flex h-7 w-7 items-center justify-center rounded-full bg-danger text-white" onClick={() => setExchangePick(null)}><Icon name="x" size={14} /></button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-4">
              <table className="dt">
                <thead><tr>{['', 'Invoice No', 'Date', 'Customer', 'Item', 'Sold / Open', 'Amount'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
                <tbody>
                  {exchangePick.rows.map((row) => {
                    const returnedFull = Number(row.availableQty ?? 1) <= 0.0005;
                    return (
                    <tr key={row._id} className={returnedFull ? 'opacity-60' : undefined}>
                      <td>
                        <button type="button" className="btn btn-primary px-2 py-1 disabled:opacity-50" disabled={exchangeBusy || returnedFull} onClick={() => takeExchangePick(row)}>
                          {returnedFull ? 'Returned' : exchangeBusy ? 'Working...' : 'Select'}
                        </button>
                      </td>
                      <td className="font-semibold">{row.invoiceNo || '-'}</td>
                      <td>{row.date ? new Date(row.date).toLocaleDateString('en-GB') : '-'}</td>
                      <td>{row.customerName}</td>
                      <td>{row.itemName || row.itemCode || '-'}</td>
                      <td>{row.soldQty ?? row.qty} / {row.availableQty ?? row.qty}</td>
                      <td>{money(row.netAmount)}</td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {showHolds && (
        <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/40 p-4 pt-20" onClick={() => setShowHolds(false)}>
          <div className="w-full max-w-3xl rounded-lg bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="text-[15px] font-semibold">Held Bills</h2>
              <button type="button" aria-label="Close" className="flex h-7 w-7 items-center justify-center rounded-full bg-danger text-white" onClick={() => setShowHolds(false)}><Icon name="x" size={14} /></button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-4">
              <table className="dt">
                <thead><tr>{['Held At', 'Customer', 'Items', 'Amount', 'Held By', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
                <tbody>
                  {holds.length === 0
                    ? <tr><td colSpan="6" className="dt-empty">No held bills</td></tr>
                    : holds.map((h) => (
                      <tr key={h._id}>
                        <td>{h.holdNo}</td>
                        <td>{h.customerName || 'Walk-in Customer'}</td>
                        <td>{h.totalQty}</td>
                        <td>{money(h.totalAmount)}</td>
                        <td>{h.createdBy}</td>
                        <td>
                          <button type="button" className="btn btn-primary px-2 py-1" onClick={() => resumeHold(h._id)}>Resume</button>
                          <button type="button" className="act-btn ml-2 bg-danger" title="Discard" onClick={() => discardHold(h._id)}><Icon name="x" size={12} /></button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {showShipping && (
        <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/40 p-4 pt-24" onClick={() => setShowShipping(false)}>
          <div className="w-full max-w-2xl rounded-lg bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="text-[15px] font-semibold">Add Shipment Charges</h2>
              <button type="button" aria-label="Close" className="flex h-7 w-7 items-center justify-center rounded-full bg-danger text-white" onClick={() => setShowShipping(false)}><Icon name="x" size={14} /></button>
            </div>
            <div className="space-y-3 p-4">
              <PosShipmentControls
                value={shippingDraft}
                onChange={(next) => { setShippingDialogError(''); setShippingDraft(next); }}
                isInterstate={isInterstate}
              />
              {shippingDialogError && (
                <div className="text-[12px] font-medium text-danger">{shippingDialogError}</div>
              )}
              <div className="flex justify-end gap-2">
                <button type="button" className="btn" onClick={() => setShowShipping(false)}>Cancel</button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    const check = validateShipmentInput(shippingDraft);
                    if (!check.ok) { setShippingDialogError(check.error); return; }
                    if (!isShipmentEnabled(shippingDraft.enabled)) {
                      setShippingDetails(emptyShipment());
                    } else {
                      setShippingDetails({ ...shippingDraft, enabled: true, legacyAmount: 0 });
                    }
                    setShowShipping(false);
                  }}
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {showCustomerForm && canCreateCustomer && (
        <CustomerForm
          values={customerForm}
          setValues={setCustomerForm}
          typeOptions={customerTypes}
          typeLocked={false}
          onClose={closeCustomerForm}
          onSave={saveCustomer}
          saving={savingCustomer}
          error={customerFormError}
          existingMatches={existingCustomerMatches}
          onUseExisting={useExistingCustomer}
        />
      )}
    </div>
  );
}

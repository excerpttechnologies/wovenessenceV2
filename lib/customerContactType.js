/* Which Customer Contact Type is the B2B Interstore one?

   The Customer form shows its Price / Agent / Credit / Tax-Other setup only
   for B2B Interstore. The type is identified from the Contact Type MASTER
   record - the name stored on the record `typeId` points at - not from a
   dropdown index or the label the picker happens to render.

   The picker aliases the stored name for display (lib/contactTypeLabels.js
   shows B2B INTERSTORES as "B2B SALES"), so both the stored name and that
   display alias are accepted. Comparison ignores case, spaces and
   punctuation so "B2B Interstore", "B2B INTERSTORES" and "B2B-Interstore"
   all match. */

const B2B_INTERSTORE_NAMES = new Set([
  'B2BINTERSTORE',
  'B2BINTERSTORES',
  'B2BSALES',
]);

export function normalizeContactTypeName(name) {
  return String(name ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isB2BInterstoreContactTypeName(name) {
  return B2B_INTERSTORE_NAMES.has(normalizeContactTypeName(name));
}

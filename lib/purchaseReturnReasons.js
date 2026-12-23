export const PURCHASE_RETURN_REASONS = [
  'Defective item', 'Weaving defect', 'Printing defect', 'Colour defect',
  'Damaged item', 'Stain / mark', 'Hole / tear', 'Wrong item received',
  'Quality issue', 'Excess stock', 'Excess quantity', 'Wrong design',
  'Wrong colour', 'Wrong quantity', 'Other',
];

export const returnText = (value) => typeof value === 'string' ? value.trim() : '';

export function returnReasonFields(item) {
  const reason = returnText(item?.returnReason);
  const returnReason = PURCHASE_RETURN_REASONS.find((option) => option.toLowerCase() === reason.toLowerCase()) || '';
  return {
    returnReason,
    otherReturnReason: returnReason === 'Other' ? returnText(item?.otherReturnReason) : '',
  };
}

export function returnReasonError(item) {
  const { returnReason, otherReturnReason } = returnReasonFields(item);
  if (!returnReason) return 'Select a return reason.';
  if (returnReason === 'Other' && !otherReturnReason) return 'Enter the reason for Other.';
  return '';
}

export function returnReasonLabel(item) {
  const reason = returnText(item?.returnReason);
  return reason.toLowerCase() === 'other' ? returnText(item?.otherReturnReason) : reason;
}

export function savedReturnReason(item, documentReason) {
  if (item?.returnReason) return returnReasonFields(item);
  const reason = returnText(documentReason);
  if (reason.toLowerCase() === 'accepted return dc') return { returnReason: '', otherReturnReason: '' };
  const fields = returnReasonFields({ returnReason: reason });
  if (fields.returnReason && fields.returnReason !== 'Other') return fields;
  return reason && reason.toLowerCase() !== 'other'
    ? { returnReason: 'Other', otherReturnReason: reason }
    : { returnReason: '', otherReturnReason: '' };
}

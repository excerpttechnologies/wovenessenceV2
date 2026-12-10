/* Display-name aliases for customer contact types.

   The stored ContactType.name is left untouched - it also feeds the prefix
   used by nextContactId when generating contact codes, and reports/imports
   may match on it. These aliases only change what pickers and lists show,
   and only for rows whose contactType is 'Customer'. */

const CUSTOMER_TYPE_LABELS = {
  'B2B INTERSTORES': 'B2B SALES',
  'RETAIL': 'E-COMM',
};

export function contactTypeDisplayName(name, contactType) {
  const text = String(name ?? '').trim();
  if (contactType !== 'Customer') return text;
  return CUSTOMER_TYPE_LABELS[text.toUpperCase()] || text;
}

const typeKey = (text) => String(text ?? '').trim().replace(/\s+/g, ' ').toUpperCase();

export function contactTypeOption(row) {
  const name = String(row.name ?? '').trim();
  const label = contactTypeDisplayName(name, row.contactType);
  return {
    value: String(row._id),
    label,
    name,
    loyaltySchemeId: row.loyaltySchemeId ? String(row.loyaltySchemeId) : '',
    loyaltyPointsApplicable: Boolean(row.loyaltySchemeId),
  };
}

export function distinctContactTypeOptions(rows, { businessId = '', query = '' } = {}) {
  const groups = new Map();
  const term = typeKey(query);
  for (const row of rows) {
    const status = typeKey(row.status);
    if (status && status !== 'ACTIVE') continue;
    const option = contactTypeOption(row);
    const key = typeKey(option.label);
    if (!key) continue;

    // Prefer the current company's type, then a shared type, then another
    // authorized company's type. Stable IDs break ties within the same scope.
    const owner = String(row.businessId ?? '');
    const scopeRank = businessId && owner === businessId ? 0 : owner ? 2 : 1;
    const rank = scopeRank * 2 + (status === 'ACTIVE' ? 0 : 1);
    const existing = groups.get(key);
    const matches = key.includes(term) || typeKey(option.name).includes(term);
    if (!existing || rank < existing.rank || (rank === existing.rank && option.value < existing.option.value)) {
      groups.set(key, { option, rank, matches: matches || Boolean(existing?.matches) });
    } else if (matches) {
      existing.matches = true;
    }
  }
  return [...groups.values()]
    .filter((group) => group.matches)
    .map((group) => group.option)
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));
}

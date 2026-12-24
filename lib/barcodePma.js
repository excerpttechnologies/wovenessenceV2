/* PM / PMA (barcodeLabel.p_m_f) resolver.

   The Barcode Report's "PM / PMA" field reads the stored `p_m_f` column. Older
   imports left that column blank while the same attribute was recorded on the
   barcode row in another explicit place:
     - the other ERP's Details snapshot (`sourcePayload`) carries
       "P-M-F :\nPURE" / "P-M-F :FAUX";
     - legacy Print Description / Supplier Description / Design Number text
       carries an explicit PURE / FAUX / MIX / FAIX / FUAX token and/or the
       "(SM)" marker (e.g. "APX 0.97 MTR CUT, (SM) PURE RAW SILK ...");
     - old generated rows carry goodsType 'P-M-F' when p_m_f itself is blank.

   Resolution order keeps the stored column authoritative whenever it has any
   value (including '0' or '(SM)'), then reads only this barcode row's own
   explicit fields/snapshot, never another barcode's or another purchase's
   data. When nothing is genuinely present the value stays '' (shown as "-"). */

const PURITY_TOKEN = /\b(PURE|FAUX|MIX|FAIX|FUAX)\b/i;
const SM_MARKER = /\(\s*SM\s*\)/i;
const EXPLICIT_ATTR = /(?:(?:^|[^A-Za-z])P\s*-\s*M\s*-\s*F|(?:^|[^A-Za-z])PMA)\s*[:=]\s*([^\n\r|;]+)/i;
const PAYLOAD_KEYS = ['p_m_f', 'pmf', 'pma', 'P-M-F', 'PMA', 'PMF'];
const TEXT_FIELDS = ['printDescription', 'supplierDescription', 'designNo', 'description', 'itemName'];

function normalizePmfValue(raw) {
  const s = String(raw ?? '').trim().replace(/[.,;]+$/, '');
  if (!s) return '';
  const hasSm = /^\(\s*SM\s*\)/i.test(s);
  const rest = s.replace(/^\(\s*SM\s*\)/i, '').trim();
  const token = rest.match(PURITY_TOKEN);
  if (hasSm) return token ? `(SM) ${token[1].toUpperCase()}` : '(SM)';
  if (token) return token[1].toUpperCase();
  return s.slice(0, 60);
}

function extractExplicitAttr(text) {
  const s = String(text ?? '');
  if (!s.trim()) return '';
  const match = s.match(EXPLICIT_ATTR);
  if (!match) return '';
  return normalizePmfValue(match[1]);
}

function extractDescriptionMarker(text) {
  const s = String(text ?? '');
  if (!s.trim()) return '';
  const token = s.match(PURITY_TOKEN);
  const hasSm = SM_MARKER.test(s);
  if (token) {
    const value = token[1].toUpperCase();
    return hasSm ? `(SM) ${value}` : value;
  }
  if (hasSm) return '(SM)';
  return '';
}

function extractFromPayload(payload) {
  if (payload === null || payload === undefined) return '';
  const text = String(payload).trim();
  if (!text) return '';
  if (text.startsWith('{')) {
    try {
      const obj = JSON.parse(text);
      if (obj && typeof obj === 'object') {
        for (const key of PAYLOAD_KEYS) {
          if (Object.prototype.hasOwnProperty.call(obj, key)) {
            const value = obj[key];
            if (value !== null && value !== undefined && String(value).trim() !== '') {
              return normalizePmfValue(value) || String(value).trim();
            }
          }
        }
        const attrs = obj['Item Attributes'] ?? obj.attributes;
        if (typeof attrs === 'string') {
          const explicit = extractExplicitAttr(attrs);
          if (explicit) return explicit;
          const marker = extractDescriptionMarker(attrs);
          if (marker) return marker;
        }
      }
    } catch {
      /* not JSON - fall through to the plain-text snapshot */
    }
  }
  return extractExplicitAttr(text);
}

/* Returns { value, stored, source }.
     value  - the PM / PMA value to display ('' when genuinely unavailable)
     stored - the raw stored p_m_f (trimmed)
     source - 'p_m_f' | 'sourcePayload' | 'description' | 'goodsType' | 'none' */
export function resolveBarcodePma(unit) {
  if (!unit || typeof unit !== 'object') return { value: '', stored: '', source: 'none' };

  const storedRaw = unit.p_m_f;
  const stored = storedRaw === null || storedRaw === undefined ? '' : String(storedRaw).trim();
  if (stored !== '') return { value: stored, stored, source: 'p_m_f' };

  const payloadValue = extractFromPayload(unit.sourcePayload);
  if (payloadValue) return { value: payloadValue, stored: '', source: 'sourcePayload' };

  for (const field of TEXT_FIELDS) {
    const explicit = extractExplicitAttr(unit[field]);
    if (explicit) return { value: explicit, stored: '', source: 'description' };
  }

  if (String(unit.goodsType ?? '').trim().toUpperCase() === 'P-M-F') {
    return { value: 'P-M-F', stored: '', source: 'goodsType' };
  }

  for (const field of TEXT_FIELDS) {
    const marker = extractDescriptionMarker(unit[field]);
    if (marker) return { value: marker, stored: '', source: 'description' };
  }

  return { value: '', stored: '', source: 'none' };
}

import { BARCODE_SEPARATOR, barcodeKey, canonicalBarcodeValue } from '@/lib/barcodeValue';
import { getImageUrl } from '@/lib/imageUrl';

const text = value => String(value ?? '').trim();
const itemCodeKey = value => text(value).toUpperCase();
const barcodeImageKey = value => barcodeKey(value).toUpperCase();

export function galleryBarcodeLookups(rows) {
  return [...new Set(rows.flatMap(row => [row.galleryPhoto?.barcodeGenerated, row.galleryPhoto?.barcodeNo, ...(row.galleryBarcodes || [])]
    .flatMap(value => {
      const compact = canonicalBarcodeValue(value);
      return [text(value), compact, compact.split('*').join(BARCODE_SEPARATOR)];
    })
    .flatMap(value => [value, value.toUpperCase(), value.toLowerCase()])).filter(Boolean))];
}

function imageReference(value) {
  const resolved = getImageUrl(value);
  if (!resolved) return '';
  if (/^data:/i.test(resolved)) return /^data:image\/(jpeg|png|gif|webp|avif);base64,/i.test(resolved) ? resolved : '';
  if (!/^(https?:\/\/|\/[^/])/i.test(resolved)) return '';
  const path = resolved.split(/[?#]/, 1)[0];
  const ext = /\.([a-z\d]{1,8})$/i.exec(path)?.[1];
  return !ext || /^(jpe?g|png|gif|webp|avif|bmp|svg|heic|heif|tiff?|ico)$/i.test(ext) ? resolved : '';
}

export function stockGalleryImageResolver(items, photos) {
  const byId = new Map();
  const byScopeCode = new Map();
  const byBarcode = new Map();
  for (const item of items) {
    byId.set(text(item._id), item);
    if (!item.itemCode || !item.businessId) continue;
    const key = text(item.businessId) + '|' + itemCodeKey(item.itemCode);
    byScopeCode.set(key, byScopeCode.has(key) ? null : item);
  }
  for (const photo of photos) {
    const key = barcodeImageKey(photo.barcodeGenerated);
    if (!key) continue;
    const matches = byBarcode.get(key) || [];
    matches.push(photo);
    byBarcode.set(key, matches);
  }

  return (row) => {
    const source = row.galleryPhoto;
    if (!source) return [];
    const combined = Boolean(row.combined);
    const business = text(row._id?.business) || text(source.businessId);
    const location = text(row._id?.location) || text(source.locationId);
    const bizSet = new Set([...(row.businessIds || []), business].map(text).filter(Boolean));
    const locSet = new Set([...(row.locationIds || []), location].map(text).filter(Boolean));
    const codes = new Set((row.galleryItemCodes || []).map(itemCodeKey).filter(Boolean));
    const ids = new Set((row.galleryItemIds || []).map(text).filter(Boolean));
    const values = new Set((row.galleryBarcodes || []).map(barcodeImageKey).filter(Boolean));
    if (!combined && (codes.size > 1 || ids.size > 1 || values.size > 1)) return [];

    const code = itemCodeKey(source.itemCode) || [...codes][0] || '';
    const itemId = text(source.itemId) || [...ids][0] || '';
    const linked = byId.get(itemId);
    const item = linked && (!linked.businessId || text(linked.businessId) === business || (combined && bizSet.has(text(linked.businessId))))
      && (!code || !linked.itemCode || itemCodeKey(linked.itemCode) === code)
      ? linked : !linked && business && code ? byScopeCode.get(business + '|' + code) : null;
    const productCode = code || itemCodeKey(item?.itemCode);

    const keys = new Set([source.barcodeGenerated || [...values][0], source.barcodeNo, ...(combined ? values : [])].map(barcodeImageKey).filter(Boolean));
    let barcodeAsset = [];
    for (const key of keys) {
      const photo = (byBarcode.get(key) || []).find(candidate =>
        (!candidate.businessId || (combined ? bizSet.has(text(candidate.businessId)) : text(candidate.businessId) === business))
        && (!candidate.locationId || (combined ? locSet.has(text(candidate.locationId)) : text(candidate.locationId) === location))
        && (!candidate.itemCode || !productCode || itemCodeKey(candidate.itemCode) === productCode || (combined && codes.has(itemCodeKey(candidate.itemCode))))
        && (imageReference(candidate.imageUrl) || imageReference(candidate.filePath)));
      if (photo) {
        barcodeAsset = [photo.imageUrl, photo.filePath];
        break;
      }
    }
    return [...new Set([source.imageUrl, source.filePath, ...barcodeAsset].map(imageReference).filter(Boolean))];
  };
}

import assert from 'node:assert/strict';
import test from 'node:test';
import { galleryBarcodeLookups, stockGalleryImageResolver } from '../app/api/reports/stock-gallery/images.js';

const stock = {
  _id: { business: 'temple', location: 'jnr' },
  galleryPhoto: { barcodeNo: '9A1001', barcodeGenerated: 'G1 * 2 * 3 * 4', itemCode: 'FAB-01' },
};
const image = path => 'https://example.test/' + path;

test('exact stock photo, exact mobile barcode and scoped master are tried in order', () => {
  const resolve = stockGalleryImageResolver([
    { _id: 'wrong', businessId: 'other', name: 'Fabrics', itemCode: 'FAB-01', image: image('other.jpg') },
    { _id: 'correct', businessId: 'temple', itemCode: 'FAB-01', image: { url: image('master.jpg') } },
  ], [
    { barcodeGenerated: 'G1*2*3*4', itemCode: 'FAB-02', imageUrl: image('wrong-code.jpg') },
    { barcodeGenerated: 'G1*2*3*4', itemCode: 'FAB-01', locationId: 'other', imageUrl: image('wrong-branch.jpg') },
    { barcodeGenerated: 'G1*2*3*4', itemCode: 'FAB-01', locationId: 'jnr', imageUrl: image('mobile.jpg') },
    { barcodeGenerated: 'G1*2*3*5', itemCode: 'FAB-01', imageUrl: image('another-barcode.jpg') },
  ]);
  assert.deepEqual(resolve({ ...stock, galleryPhoto: {
    ...stock.galleryPhoto, imageUrl: image('stock.webp'), filePath: image('stock.webp'),
  } }), [image('stock.webp'), image('mobile.jpg'), image('master.jpg')]);
  assert.deepEqual(resolve({ ...stock, _id: { business: 'temple', location: 'warehouse' } }), [image('master.jpg')]);
});

test('ambiguous barcode or master identity never borrows a photo', () => {
  const resolve = stockGalleryImageResolver([
    { _id: 'id1', businessId: 'temple', itemCode: 'FAB-01', image: image('first.jpg') },
    { _id: 'id2', businessId: 'temple', itemCode: 'FAB-01', image: image('second.jpg') },
    { _id: 'by-name', businessId: 'temple', itemCode: 'FAB-02', name: 'FAB-01', image: image('name-only.jpg') },
  ], []);
  assert.deepEqual(resolve(stock), []);
  assert.deepEqual(resolve({ ...stock, galleryPhoto: { ...stock.galleryPhoto, itemId: 'id2' } }), [image('second.jpg')]);
  assert.deepEqual(resolve({ ...stock, galleryItemIds: ['id1', 'id2'] }), []);
  assert.deepEqual(resolve({ ...stock, galleryItemCodes: ['FAB-01', 'FAB-02'] }), []);
  assert.deepEqual(resolve({ ...stock, galleryBarcodes: ['G1*2*3*4', 'G1*2*3*5'] }), []);
  assert.deepEqual(resolve({ ...stock, galleryPhoto: { ...stock.galleryPhoto, itemId: 'by-name' } }), []);
});

test('missing and non-image paths yield no candidate and barcode queries use full identities', () => {
  const resolve = stockGalleryImageResolver([], []);
  assert.deepEqual(resolve({ ...stock, galleryPhoto: {
    ...stock.galleryPhoto, imageUrl: image('spec.pdf'), filePath: '',
  } }), []);
  const keys = galleryBarcodeLookups([stock, stock, { galleryPhoto: { barcodeGenerated: 'G3 * 1 * 2' } }]);
  assert.ok(keys.includes('G1*2*3*4'));
  assert.ok(keys.includes('9A1001'));
  assert.ok(keys.includes('G3*1*2'));
  assert.ok(!keys.includes('G3*1'));
  assert.equal(new Set(keys).size, keys.length);
});

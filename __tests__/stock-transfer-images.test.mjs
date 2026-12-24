import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { transform } from 'sucrase';
import { shape } from '@/lib/inventory';
import { getImageUrl } from '@/lib/imageUrl';
import { clearImageFallbackCache } from '@/lib/useImageFallback';

const source = readFileSync(new URL('../components/StockTransferForm.jsx', import.meta.url), 'utf8');
// Render the actual isolated image components with React and the real fallback
// hook. No router/scope mocks or changes to the production component are needed.
const imageComponents = source.slice(source.indexOf('export function StockTransferImage'));
const compiled = transform(imageComponents, {
  transforms: ['jsx'],
  jsxRuntime: 'automatic',
  production: true,
}).code.replace('"react/jsx-runtime"', JSON.stringify(import.meta.resolve('react/jsx-runtime')));
const dependencies = `
  import { useState, useRef, useEffect } from ${JSON.stringify(import.meta.resolve('react'))};
  import { createPortal } from ${JSON.stringify(import.meta.resolve('react-dom'))};
  import { useImageWithFallback } from ${JSON.stringify(new URL('../lib/useImageFallback.js', import.meta.url).href)};
`;
const { StockTransferImage } = await import('data:text/javascript;base64,'
  + Buffer.from(dependencies + compiled).toString('base64'));
const photo = code => `https://photos.example.test/${code}.jpg`;
const unit = (code, extra = {}) => ({ _id: code, barcodeNo: code, qtyNum: 1, uomType: 'PC', status: 'IN_STOCK', ...extra });

test('scan serializer retains each selected barcode image independently across PC/MTR and Unique/Batch rows', () => {
  const rows = [
    unit('PC-UNIQUE', { imageUrl: photo('PC-UNIQUE'), batchType: 'Unique' }),
    unit('PC-BATCH', { imageUrl: photo('PC-BATCH'), batchType: 'Batch', qtyNum: 4 }),
    unit('MTR-UNIQUE', { imageUrl: photo('MTR-UNIQUE'), uomType: 'MTR', qtyNum: 6.5 }),
    unit('MTR-BATCH', { imageUrl: photo('MTR-BATCH'), uomType: 'MTR', batchType: 'Batch', qtyNum: 9.25 }),
  ];
  const snapshots = structuredClone(rows);
  const results = rows.map(shape);
  assert.deepEqual(results.map(row => row.image), rows.map(row => row.imageUrl));
  assert.deepEqual(results.map(row => row.qty), [1, 4, 6.5, 9.25]);
  assert.deepEqual(rows, snapshots, 'image resolution must not mutate barcode records');
});

test('generated and legacy image fields reuse shared URL normalization and upload-key resolution', () => {
  const generated = shape(unit('', { barcodeGenerated: 'G1 * 1 * 2', imageUrl: 'images/G1/photo.jpg' }));
  assert.equal(generated.barcodeNo, 'G1 * 1 * 2');
  assert.equal(generated.image, getImageUrl('images/G1/photo.jpg'));
  const legacy = shape(unit('8A1002', { oldBarcode: '8A1001', filePath: '11A/11A2466.jpg' }));
  assert.equal(legacy.image, getImageUrl('11A/11A2466.jpg'));
  const key = 'ab/' + 'ab'.repeat(32) + '.jpg';
  assert.equal(shape(unit('UPLOAD', { filePath: key })).image, '/api/files/' + key);
  assert.equal(shape(unit('PHOTO-PRIORITY', { imageUrl: photo('own'), filePath: photo('old') })).image, photo('own'));
});

test('missing images stay empty and never borrow another row image', () => {
  assert.equal(shape(unit('NO-PHOTO-TRANSFER-TEST')).image, '');
  const first = shape(unit('FIRST', { imageUrl: photo('FIRST') }));
  const second = shape(unit('SECOND', { imageUrl: photo('SECOND') }));
  assert.notEqual(first.image, second.image);
  assert.equal(shape(unit('NO-PHOTO-TRANSFER-TEST')).image, '');
});

test('thumbnail renders a fixed 60px lazy-loaded contain image with correct barcode identity', () => {
  clearImageFallbackCache();
  const html = renderToStaticMarkup(React.createElement(StockTransferImage, {
    src: photo('PC-UNIQUE'), barcodeNo: 'PC-UNIQUE', itemName: 'Printed fabric',
  }));
  assert.match(html, /src="https:\/\/photos\.example\.test\/PC-UNIQUE\.jpg"/);
  assert.match(html, /width="60" height="60" loading="lazy"/);
  assert.match(html, /object-contain/);
  assert.match(html, /aria-label="Enlarge image of PC-UNIQUE"/);
  assert.match(html, /alt="PC-UNIQUE - Printed fabric"/);
});

test('thumbnail renders No Image at the same size when no URL is available', () => {
  const html = renderToStaticMarkup(React.createElement(StockTransferImage, {
    src: '', barcodeNo: 'NO-PHOTO-TRANSFER-TEST',
  }));
  assert.match(html, /No Image/);
  assert.match(html, /h-\[60px\] w-\[60px\]/);
  assert.match(html, /disabled=""/);
  assert.doesNotMatch(html, /<img/);
});

test('table places Image directly after serial number and uses the existing scan response only', () => {
  const header = source.slice(source.indexOf('<thead>'), source.indexOf('</thead>'));
  assert.match(header, />#<\/th>\s*<th[^>]+>Image<\/th>\s*<th[^>]+>Barcode \/ Item Code<\/th>/);
  assert.match(source, /colSpan=\{11\}/);
  assert.match(source, /<StockTransferImage src=\{l\.image\} barcodeNo=\{l\.barcodeNo\}/);
  assert.match(source, /\.\.\.res\.unit,\s*qty: defaultQty,\s*availQty: avail/);
  assert.match(source, /lines: lines\.map\(\(l\) => \(\{ barcodeNo: l\.barcodeNo, qty: Number\(l\.qty\) \}\)\)/);
  const imageOnlySource = source.slice(source.indexOf('export function StockTransferImage'));
  assert.doesNotMatch(imageOnlySource, /fetch\(|lookup\(|setLines\(/);
  assert.match(imageOnlySource, /onMouseEnter=\{showHover\}/);
  assert.match(imageOnlySource, /role="tooltip"/);
  assert.match(imageOnlySource, /role="dialog"/);
  assert.match(imageOnlySource, /createPortal\(/);
  assert.match(imageOnlySource, /onError=\{image\.onError\}/);
});

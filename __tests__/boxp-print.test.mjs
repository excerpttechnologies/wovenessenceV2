import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createServer } from 'node:net';
import path from 'node:path';
import { test } from 'node:test';
import { BOXP_ORIGIN, BOXP_QUEUE, boxpTarget, validateBoxpZpl } from '../lib/boxpPrintProtocol.mjs';
import {
  DEFAULT_ZPL_CONFIG,
  DEFAULT_BOXP_CONFIG,
  DEFAULT_TSC_SINGLE_CONFIG,
  mmToDots,
  generateSingleLabelZpl,
  generateBatchZpl90x68,
  generateTestPrn,
} from '../lib/zpl90x68.js';
import { createBoxpBridge, windowsBoxp } from '../scripts/boxpPrintBridge.mjs';

test('TSC Single Label uses exact same 90x68mm preprinted config as BOXP with TSC identity', () => {
  assert.equal(DEFAULT_TSC_SINGLE_CONFIG.labelWidthMm, DEFAULT_BOXP_CONFIG.labelWidthMm);
  assert.equal(DEFAULT_TSC_SINGLE_CONFIG.labelHeightMm, DEFAULT_BOXP_CONFIG.labelHeightMm);
  assert.equal(DEFAULT_TSC_SINGLE_CONFIG.dpi, DEFAULT_BOXP_CONFIG.dpi);
  assert.equal(DEFAULT_TSC_SINGLE_CONFIG.printWidth, DEFAULT_BOXP_CONFIG.printWidth);
  assert.equal(DEFAULT_TSC_SINGLE_CONFIG.labelLength, DEFAULT_BOXP_CONFIG.labelLength);
  assert.equal(DEFAULT_TSC_SINGLE_CONFIG.layoutMode, 'exact_prn');
  assert.equal(DEFAULT_TSC_SINGLE_CONFIG.barcodeOrientation, 'R');
  assert.equal(DEFAULT_TSC_SINGLE_CONFIG.printerModel, 'TSC TE310');

  const row = {
    barcodeNo: '12A5076',
    barcodeGenerated: 'G567 * 05492 * 1 * 2',
    printDescription: 'FANCY , REAL BANDHANI TIE & DIE SAREE, ',
    hsn: '520811',
    itemCode: '15-S-CTN',
    encodedPurRate: 'MAOT',
    qty: '1',
    uom: 'PC',
    offerPrice: '2230',
    retailPrice: '2480',
    copies: 1,
  };
  assert.equal(
    generateSingleLabelZpl(row, DEFAULT_TSC_SINGLE_CONFIG),
    generateSingleLabelZpl(row, DEFAULT_BOXP_CONFIG)
  );
});

test('BOXP preprinted 90x68mm sticker prints ONLY inside bottom-right white area with zero overlap', () => {
  assert.equal(mmToDots(90, 300), 1063);
  assert.equal(mmToDots(68, 300), 803);
  assert.equal(DEFAULT_BOXP_CONFIG.layoutMode, 'exact_prn');
  assert.equal(DEFAULT_BOXP_CONFIG.barcodeOrientation, 'R');
  assert.equal(DEFAULT_BOXP_CONFIG.printWidth, 1063);
  assert.equal(DEFAULT_BOXP_CONFIG.labelLength, 803);

  const sampleRows = [1, 2, 3, 4, 5].map((serial, idx) => ({
    barcodeNo: `12A507${5 + idx}`,
    barcodeGenerated: `G567 * 05492 * 1 * ${serial}`,
    printDescription: 'FANCY , REAL BANDHANI TIE & DIE SAREE, ',
    hsn: '520811',
    itemCode: '15-S-CTN',
    encodedPurRate: 'MAOT',
    qty: idx === 4 ? '2.50' : '1',
    uom: idx === 4 ? 'MTR' : 'PC',
    offerPrice: '2230',
    retailPrice: '2480',
    copies: 1,
  }));

  const batch5 = generateBatchZpl90x68(sampleRows, DEFAULT_BOXP_CONFIG);
  assert.equal(validateBoxpZpl(batch5), 5);
  assert.equal((batch5.match(/\^XA/g) || []).length, 6); // 1 header + 5 labels
  assert.equal((batch5.match(/\^XZ/g) || []).length, 6);

  // Must match preprinted feed orientation (^BCR / ^A0R) on 1063 x 803 media
  assert.match(batch5, /\^BCR/);
  assert.match(batch5, /\^A0R/);
  assert.doesNotMatch(batch5, /\^BCN/);
  assert.match(batch5, /\^PW1063/);
  assert.match(batch5, /\^LL803/);

  // Encodes barcodeNo ONLY (not composed reference)
  assert.match(batch5, /\^FD12A>55076\^FS/);
  assert.match(batch5, /\^FDG567\*05492\*1\*2\^FS/);
  assert.match(batch5, /\^FD2\.50 MTR\^FS/);
  assert.match(batch5, /\^FD1 PC\^FS/);
  assert.match(batch5, /\^FDRATE:2480\/-\^FS/);
  assert.match(batch5, /\^FD\(Inclusive all taxes\)\^FS/);
  assert.match(batch5, /\^FDDRY WASH ONLY\^FS/);
  assert.match(batch5, /\^FDNo exchange, No Guarantee, No Return\^FS/);

  // Every single barcode 12A5075–12A5079 MUST stay strictly inside bottom-right white area:
  //   X < 490 (below top preprinted golden branding!)
  //   Y >= 177 (right of left preprinted vertical strip!)
  const coordsList = sampleRows.map((row) => {
    const zpl = generateSingleLabelZpl(row, DEFAULT_BOXP_CONFIG);
    const bc = /\^FO(\d+),(\d+)\s*\^BY(\d+)\^BCR,(\d+),N,N\^FD([^^]+)\^FS/.exec(zpl);
    assert.ok(bc, `Expected ^BCR barcode on ${row.barcodeNo}`);
    const bcX = Number(bc[1]);
    const bcY = Number(bc[2]);
    const bcH = Number(bc[4]);
    assert.ok(bcX + bcH <= 490, `Barcode enters top golden branding: ${bcX + bcH}`);
    assert.ok(bcY >= 177, `Barcode enters left strip: ${bcY}`);

    const id = new RegExp(`\\^FT(\\d+),(\\d+)\\s*\\^A0R,(\\d+),\\d+\\^FD${row.barcodeNo}\\^FS`).exec(zpl);
    assert.ok(id, `Expected barcodeNo ${row.barcodeNo}`);
    const idTop = Number(id[1]) + Number(id[3]);
    assert.ok(bcX - idTop >= 18, `Barcode overlaps ${row.barcodeNo}: gap=${bcX - idTop}`);

    const rate = /\^FT(\d+),(\d+)\s*\^A0R,\d+,\d+\^FDRATE:2480\/-\^FS/.exec(zpl);
    assert.ok(rate, 'Expected RATE line');
    assert.equal(Number(rate[2]), 177, 'RATE must be left-aligned at Y=177');

    for (const m of zpl.matchAll(/\^(?:FO|FT)(\d+),(\d+)/g)) {
      const x = Number(m[1]);
      const y = Number(m[2]);
      assert.ok(x >= 18 && x < 490, `Field X=${x} outside white area [18..490) on ${row.barcodeNo}`);
      assert.ok(y >= 177 && y < 790, `Field Y=${y} outside white area [177..790) on ${row.barcodeNo}`);
    }
    return { bcX, bcY, bcH, idX: Number(id[1]), idY: Number(id[2]), rateX: Number(rate[1]), rateY: Number(rate[2]) };
  });

  // All 5 labels (especially 12A5076) must share IDENTICAL coordinates
  for (let i = 1; i < coordsList.length; i++) {
    assert.deepEqual(coordsList[i], coordsList[0], `Label ${sampleRows[i].barcodeNo} misaligned vs ${sampleRows[0].barcodeNo}`);
  }

  // 50 consecutive labels stay valid, independent, and ordered
  const fifty = Array.from({ length: 50 }, (_, i) => ({
    ...sampleRows[i % sampleRows.length],
    barcodeNo: `12A${5075 + i}`,
    copies: 1,
  }));
  const batch50 = generateBatchZpl90x68(fifty, DEFAULT_BOXP_CONFIG);
  assert.equal(validateBoxpZpl(batch50), 50);
  assert.equal((batch50.match(/\^XA/g) || []).length, 51);
});

test('accepts existing BOXP layouts, preserves label order, and validates targets', () => {
  for (const layoutMode of ['exact_prn', 'rotated_full', 'preview_match']) {
    const original = generateTestPrn(2, { ...DEFAULT_ZPL_CONFIG, layoutMode });
    assert.equal(validateBoxpZpl(original), 2);
    assert.throws(() => validateBoxpZpl(original.replace('^XZ', '^JUFA^XZ')));
    assert.throws(() => validateBoxpZpl(original.replace('^PQ1', '^PQ1234')));
  }
  const data = Array.from({ length: 100 }, (_, i) => ({ barcodeNo: `G${1000 + i}`, qty: 1, uom: 'PC', copies: 1 }));
  const zpl = generateBatchZpl90x68(data);
  assert.equal(validateBoxpZpl(zpl), 100);
  assert.deepEqual([...zpl.matchAll(/\^FD(G\d{4})\^FS/g)].map((row) => row[1]), data.map((row) => row.barcodeNo));
  assert.equal(boxpTarget({ type: 'usb', name: BOXP_QUEUE }).name, BOXP_QUEUE);
  assert.equal(boxpTarget({ type: 'network', ip: '192.168.12.25', port: 9100 }).ip, '192.168.12.25');
  for (const ip of ['127.0.0.1', '0.0.0.0', '8.8.8.8', '192.168.0.020', 'printer.lan']) {
    assert.throws(() => boxpTarget({ type: 'network', ip, port: 9100 }));
  }
});

test('requires an authorized ERP origin and pairing key, and records each job once', async () => {
  const jobsDirectory = await mkdtemp(path.join(tmpdir(), 'boxp-test-'));
  const key = 'fixture-key';
  let writes = 0;
  let disconnected = false;
  let nextResult = 'accepted';
  const server = createBoxpBridge({
    key, origins: new Set([BOXP_ORIGIN]), jobsDirectory,
    printer: {
      list: async () => ({ spooler: true, printers: [{ name: BOXP_QUEUE }] }),
      check: async () => {
        if (disconnected) throw new Error('The BOXP USB device is disconnected.');
        return { message: 'fixture connected' };
      },
      send: async () => { writes++; return { state: nextResult, message: 'fixture response' }; },
    },
  });
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${server.address().port}`;
    const headers = { Origin: BOXP_ORIGIN, Authorization: `Bearer ${key}` };
    const job = (jobId) => fetch(url + '/jobs', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId, target: { type: 'usb', name: BOXP_QUEUE }, zpl: generateTestPrn() }),
    });
    assert.equal((await fetch(url + '/printers')).status, 403);
    assert.equal((await fetch(url + '/printers', { headers: { ...headers, Origin: 'https://other.example' } })).status, 403);
    assert.equal((await fetch(url + '/printers', { headers: { Origin: BOXP_ORIGIN } })).status, 401);
    const preflight = await fetch(url + '/jobs', { method: 'OPTIONS', headers: { Origin: BOXP_ORIGIN } });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), BOXP_ORIGIN);
    assert.equal((await (await fetch(url + '/printers', { headers })).json()).printers[0].name, BOXP_QUEUE);

    const id = randomUUID();
    const result = await (await job(id)).json();
    assert.equal(result.state, 'accepted');
    assert.equal(result.labels, 1);
    assert.equal((await job(id)).status, 409);
    assert.equal(writes, 1);
    const status = await (await fetch(url + '/jobs/' + id, { headers })).json();
    assert.equal(status.state, 'accepted');

    disconnected = true;
    assert.equal((await (await job(randomUUID())).json()).state, 'failed');
    assert.equal(writes, 1);
    disconnected = false;
    nextResult = 'unknown';
    const ambiguous = randomUUID();
    assert.equal((await (await job(ambiguous)).json()).state, 'unknown');
    assert.equal((await job(ambiguous)).status, 409);
    assert.equal(writes, 2);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await rm(jobsDirectory, { recursive: true, force: true });
  }
});

test('a network check sends no bytes and a single RAW write preserves the ZPL', async () => {
  const payloads = [];
  const server = createServer((socket) => {
    const bytes = [];
    socket.on('data', (chunk) => bytes.push(chunk));
    socket.on('end', () => payloads.push(Buffer.concat(bytes).toString('utf8')));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  // Exercise the transport against a local test socket. The public bridge
  // separately rejects loopback and public IPs as selectable printer hosts.
  const target = { type: 'network', ip: '127.0.0.1', port: server.address().port };
  const zpl = generateTestPrn(2);
  try {
    await windowsBoxp.check(target);
    const result = await windowsBoxp.send(target, zpl);
    assert.equal(result.state, 'sent');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
  assert.deepEqual(payloads, ['', zpl]);
  await assert.rejects(windowsBoxp.check(target), /RAW connection failed/);
});

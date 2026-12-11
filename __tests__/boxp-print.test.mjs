import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createServer } from 'node:net';
import path from 'node:path';
import { test } from 'node:test';
import { BOXP_ORIGIN, BOXP_QUEUE, boxpTarget, validateBoxpZpl } from '../lib/boxpPrintProtocol.mjs';
import { DEFAULT_ZPL_CONFIG, generateBatchZpl90x68, generateTestPrn } from '../lib/zpl90x68.js';
import { createBoxpBridge, windowsBoxp } from '../scripts/boxpPrintBridge.mjs';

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

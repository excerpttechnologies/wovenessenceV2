import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const webpack = require('next/dist/compiled/webpack/webpack');
webpack.init();
const temp = await mkdtemp(path.join(tmpdir(), 'grc-tsc-check-'));
const output = process.argv[2] ? path.resolve(process.argv[2]) : null;
let chrome;
let server;
let socket;

async function waitFor(read) {
  for (let i = 0; i < 200; i += 1) {
    const result = await read().catch(() => null);
    if (result) return result;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('Headless Chrome did not start.');
}

try {
  const entry = path.join(temp, 'test.mjs');
  await writeFile(entry, `
    import JsBarcode from ${JSON.stringify(require.resolve('jsbarcode'))};
    import { tscLayout, tscTestRows, tscLabelRows, renderTscRun, renderTscPage, tscPrn, printTscPages } from ${JSON.stringify(path.resolve('lib/tscLabelPrint.js'))};
    function check(condition, message) { if (!condition) throw new Error(message); }
    window.result = (async () => {
      const rows = tscTestRows();
      const layout = tscLayout();
      check(layout.widthMm === 102 && layout.columns[1].start === 52, 'Independent physical sticker origins');
      check(layout.columns.every((c) => c.y0 === 16 && c.y1 === 304), 'Two mm top and bottom padding');
      const medium = tscLayout({ dpi: 300, leftMargin: 1, rightMargin: 1, horizontalGap: 1.7, xOffset: -0.5, yOffset: 0.5, rightAdjustment: 0.4 });
      check(medium.widthMm === 103.7 && medium.columns[1].start === 52.7 && medium.dots(1) === 12, '300 DPI and measured offsets');
      let refused = false;
      try { tscLayout({ dpi: 300, horizontalGap: 8 }); } catch { refused = true; }
      check(refused, 'Oversize media must be refused');

      const pages = renderTscRun(rows, layout, 'standard');
      const calibration = renderTscRun(rows, medium, 'standard');
      check(calibration.every((page) => page.symbols.every((symbol) => symbol.moduleDots === 3)), '300 DPI whole-dot modules');
      check(pages.map((page) => page.symbols.map((s) => s.value).join('/')).join(',') === '12A1001/12A1002,12A1003/12A1004,12A1005/12A1006', 'Six-label row order');

      const ink = (page, x, y) => !(page.bitmap[y * (layout.width / 8) + (x >> 3)] & (128 >> (x & 7)));
      for (const page of pages) {
        let dark = 0;
        for (let y = 0; y < layout.height; y += 1) {
          for (let x = 0; x < layout.width; x += 1) {
            if (!ink(page, x, y)) continue;
            dark++;
            check(layout.columns.some((column) => x >= column.x0 && x < column.x1 && y >= column.y0 && y < column.y1), 'Ink outside a sticker safe area');
          }
        }
        check(dark > 2500, 'Each printed row should contain bars and text');
        page.symbols.forEach((symbol, columnIndex) => {
          const data = {};
          JsBarcode(data, symbol.value, { format: 'CODE128' });
          const bits = data.encodings[0].data;
          const y = symbol.y + 3;
          check(symbol.moduleDots === 2 && symbol.barHeight === 34, '203 DPI standard bar size preserved');
          check(Math.abs(symbol.x + symbol.symbol / 2 - layout.columns[columnIndex].center) <= 0.5, 'Independent barcode centers');
          for (let x = -symbol.quiet; x < symbol.symbol + symbol.quiet; x++) {
            const expected = x >= 0 && x < symbol.symbol && bits[Math.floor(x / symbol.moduleDots)] === '1';
            check(ink(page, symbol.x + x, y) === expected, 'CODE128 raster or quiet zone differs');
          }
        });
      }

      for (const count of [1, 5, 50, 100]) {
        const run = renderTscRun(Array.from({ length: count }, (_, i) => rows[i % rows.length]), layout, 'standard');
        check(run.length === Math.ceil(count / 2), 'Wrong row count');
        check(run.at(-1).symbols.length === (count % 2 || 2), 'Wrong slot count on the last row');
        check(run.every((page) => page.symbols[0].x === pages[0].symbols[0].x), 'Bulk row coordinates changed');
        if (count % 2) {
          check(!layout.columns.slice(1).some((column) => {
            for (let y = column.y0; y < column.y1; y++) for (let x = column.x0; x < column.x1; x++) if (ink(run.at(-1), x, y)) return true;
            return false;
          }), 'Odd print must leave the right slot blank');
        }
      }
      check(tscLabelRows([{ ...rows[0], copies: 2 }, { ...rows[1], copies: 0 }]).length === 2, 'Existing label copy counts');
      const long = { ...rows[1], barcodeGenerated: 'G893*054107412896*1*11542', encodedPurRate: 'G893 1234.56', purRate: 1234.56, qty: '123456.789', offerPrice: 1234567.89, itemName: 'LONG PRODUCT DESCRIPTION WITH EMBROIDERY AND PRINTED WOVEN BORDER DETAIL' };
      const labels = [];
      const fillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (value, x, y) {
        labels.push({ value, x, y, font: this.font, align: this.textAlign });
        fillText.apply(this, arguments);
      };
      try {
        renderTscPage([rows[0], long], layout, 'standard');
      } finally {
        CanvasRenderingContext2D.prototype.fillText = fillText;
      }
      const field = (value) => labels.find((label) => label.value === value);
      const barcodeNumber = field(rows[0].barcodeNo);
      const reference = field(rows[0].barcodeGenerated);
      const costCode = field('BJJJ');
      const hasFont = (label, size) => label?.font.replace('bold ', '700 ') === '700 ' + size + 'px Arial, sans-serif';
      check(hasFont(barcodeNumber, 23) && barcodeNumber.align === 'left', 'Larger left-aligned bold barcode number ' + JSON.stringify(barcodeNumber));
      check(hasFont(reference, 22) && reference.align === 'right', 'Larger right-aligned bold reference ' + JSON.stringify(reference));
      check(hasFont(costCode, 18) && costCode.align === 'left', 'Larger bold encoded cost code ' + JSON.stringify(costCode));
      check(costCode.x === field('540710').x && costCode.y > field('540710').y, 'Cost code directly below the HSN');
      check(field(long.barcodeGenerated)?.align === 'right', 'Long reference appears in full');
      check(labels.filter(({ value }) => value === 'BJJJ').length === 1, 'The numeric cost row has no code');
      check(!labels.some(({ value }) => value === 'G893' || value.includes('G893 ') || value.includes('1234.56')), 'Only encoded cost codes reach the raster');

      const append = document.body.append;
      let checkedPrint = false;
      document.body.append = function (...nodes) {
        append.apply(this, nodes);
        const frame = nodes.find((node) => node instanceof HTMLIFrameElement);
        if (frame) frame.contentWindow.print = () => {
          const images = [...frame.contentDocument.images];
          check(images.length === pages.length, 'Browser printing must submit one bitmap per physical row');
          check(images.every((img, i) => img.src === pages[i].src), 'Browser printing must use the preview bitmap');
          check(frame.contentDocument.querySelector('style').textContent.includes('size: 102mm 40mm'), 'Incorrect browser paper size');
          checkedPrint = true;
          frame.contentWindow.dispatchEvent(new Event('afterprint'));
        };
      };
      try { await printTscPages(pages, layout); } finally { document.body.append = append; }
      check(checkedPrint, 'The browser print document was not prepared');

      for (const { src, symbols } of pages) {
        const caption = document.createElement('div');
        caption.textContent = symbols.map((s) => s.value).join('   |   ');
        const panel = document.createElement('section');
        const img = document.createElement('img');
        img.src = src;
        panel.append(img);
        for (const column of layout.columns) {
          const border = document.createElement('div');
          border.className = 'sticker';
          border.style.left = column.start * 6 + 'px';
          panel.append(border);
        }
        document.body.append(caption, panel);
      }
      await Promise.all([...document.images].map((img) => img.decode()));
      const blob = tscPrn(pages, layout);
      const array = new Uint8Array(await blob.arrayBuffer());
      return { prn: Array.from(array), width: layout.width, height: layout.height, symbols: pages.map((page) => page.symbols) };
    })().catch((error) => ({ error: error.message }));`);
  await new Promise((resolve, reject) => {
    webpack.webpack({
      mode: 'development', devtool: false, entry, output: { path: temp, filename: 'test.js' },
      resolve: { alias: { '@': process.cwd() }, modules: [path.resolve('node_modules')] },
    }, (err, stats) => {
      if (err || stats.hasErrors()) reject(err || new Error(stats.toString({ all: false, errors: true })));
      else resolve();
    });
  });
  const html = `<!doctype html><html><meta charset="utf-8"><title>TSC alignment test</title>
    <style>body{margin:24px;font:16px Arial,sans-serif;color:#162132;background:#f2f4f6}
    h1{font-size:22px;margin-bottom:8px}p{margin:0 0 16px}section{width:612px;height:240px;position:relative;background:#fff;margin:4px 0 14px}
    img{display:block;width:612px;height:240px;image-rendering:pixelated}.sticker{box-sizing:border-box;position:absolute;top:0;width:300px;height:240px;border:1px dashed #738697}</style>
    <h1>TSC dual-column alignment test</h1><p>50 × 40 mm stickers · 2 mm horizontal gap · TTP-244 Pro 203 DPI · Calibration sample</p><script src="/test.js"></script></html>`;
  const bundle = await readFile(path.join(temp, 'test.js'));
  server = createServer((req, res) => {
    if (req.url === '/test.js') res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(bundle);
    else res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const chromePath = process.env.TSC_TEST_CHROME || (process.platform === 'win32'
    ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'google-chrome');
  const profile = path.join(temp, 'chrome');
  chrome = spawn(chromePath, [
    '--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    `--user-data-dir=${profile}`, '--remote-debugging-port=0',
    `http://127.0.0.1:${server.address().port}`,
  ], { windowsHide: true, stdio: 'ignore' });
  let spawnError;
  chrome.once('error', (err) => { spawnError = err; });
  const active = await waitFor(async () => {
    const port = await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8');
    const tabs = await (await fetch(`http://127.0.0.1:${port.split('\n')[0].trim()}/json/list`)).json();
    return tabs.find((tab) => tab.type === 'page' && tab.url.startsWith('http://127.0.0.1:' + server.address().port + '/'));
  }).catch((error) => { throw spawnError || error; });
  socket = new WebSocket(active.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let nextId = 0;
  function cdp(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      const onMessage = (event) => {
        const message = JSON.parse(event.data);
        if (message.id !== id) return;
        socket.removeEventListener('message', onMessage);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      };
      socket.addEventListener('message', onMessage);
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  const result = await waitFor(async () => (await cdp('Runtime.evaluate', {
    expression: 'window.result',
    awaitPromise: true,
    returnByValue: true,
  })).result?.value);
  assert.ok(result && !result.error, result?.error || 'Chrome did not return the rendered output');
  const prn = Buffer.from(result.prn);
  const prefix = Buffer.from('SIZE 102 mm,40 mm\r\nGAP 2 mm,0 mm\r\nDIRECTION 0\r\nREFERENCE 0,0\r\nOFFSET 0 mm\r\n');
  assert.equal(prn.subarray(0, prefix.length).toString(), prefix.toString());
  let cursor = prefix.length;
  for (let i = 0; i < 3; i++) {
    const header = Buffer.from('CLS\r\nBITMAP 0,0,102,320,0,');
    assert.equal(prn.subarray(cursor, cursor + header.length).toString(), header.toString());
    cursor += header.length + result.width / 8 * result.height;
    assert.equal(prn.subarray(cursor, cursor + 13).toString(), '\r\nPRINT 1,1\r\n');
    cursor += 13;
  }
  assert.equal(cursor, prn.length);
  if (output) {
    await mkdir(output, { recursive: true });
    await cdp('Emulation.setDeviceMetricsOverride', { width: 660, height: 940, deviceScaleFactor: 2, mobile: false });
    const screenshot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    await writeFile(path.join(output, 'tsc-test-preview.png'), Buffer.from(screenshot.data, 'base64'));
    await writeFile(path.join(output, 'tsc-test-50x40-203dpi.prn'), prn);
  }
  console.log('Passed TSC geometry, both resolutions, CODE128 raster and quiet zones, long fields, single/odd/bulk runs, browser print bitmap and paper size, and TSPL binary validation.');
  console.log(JSON.stringify(result.symbols, null, 2));
} finally {
  socket?.close();
  server?.closeAllConnections();
  server?.close();
  if (chrome?.pid && process.platform === 'win32') {
    try { execFileSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); }
    catch { /* Chrome may already be closed. */ }
  } else chrome?.kill();
  await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
}

import { createServer } from 'node:http';
import { createConnection } from 'node:net';
import { execFile } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { BOXP_BRIDGE, BOXP_ORIGIN, MAX_BOXP_ZPL, boxpTarget, validateBoxpZpl } from '../lib/boxpPrintProtocol.mjs';

const exec = promisify(execFile);
const endpoint = new URL(BOXP_BRIDGE);
const helper = fileURLToPath(new URL('./rawPrintHelper.ps1', import.meta.url));
const jobIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const maxBody = MAX_BOXP_ZPL * 2;
const timeout = 3500;

const listCommand = [
  '$ErrorActionPreference = "Stop"',
  '$running = (Get-Service Spooler).Status -eq "Running"',
  '$printers = @()',
  'if ($running) {',
  '  $usb = @(Get-PnpDevice -Class Printer -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.Status -eq "OK" -and $_.InstanceId -like "USBPRINT\\*" -and "$($_.FriendlyName) $($_.InstanceId)" -match "BOX[PB].*4304" })',
  '  $printers = @(Get-Printer | Where-Object { "$($_.Name) $($_.DriverName)" -match "BOX[PB].*4304" -and $_.DriverName -match "ZPL" } | ForEach-Object {',
  '    $queue = $_',
  '    $raw = if ($queue.PortName -notmatch "^USB[0-9]+$") { Get-PrinterPort -Name $queue.PortName -ErrorAction SilentlyContinue }',
  '    @{ name = $queue.Name; driver = $queue.DriverName; portName = $queue.PortName; status = [string]$queue.PrinterStatus;',
  '       present = [bool]($usb | Where-Object { $_.InstanceId -like "*&$($queue.PortName)" });',
  '       ip = [string]$raw.PrinterHostAddress; port = [int]$raw.PortNumber }',
  '  })',
  '}',
  '@{ spooler = $running; printers = $printers } | ConvertTo-Json -Depth 4 -Compress',
].join('\n');

async function listWindowsPrinters() {
  try {
    const { stdout } = await exec('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', listCommand], { timeout: 15000, windowsHide: true });
    return JSON.parse(stdout);
  } catch {
    throw new Error('The local bridge could not query the Windows Print Spooler.');
  }
}

function networkRequest(target, zpl = null) {
  return new Promise((resolve, reject) => {
    const socket = createConnection({ host: target.ip, port: target.port });
    let transmitting = false;
    let flushed = false;
    let errorMessage = '';
    const deadline = setTimeout(() => {
      errorMessage = 'The BOXP RAW connection timed out.';
      socket.destroy();
    }, timeout);
    socket.once('error', (err) => {
      errorMessage = `The BOXP RAW connection failed (${err.code || 'network error'}).`;
    });
    socket.once('connect', () => {
      if (zpl === null) {
        // TCP reachability alone does not identify the device or confirm paper.
        flushed = true;
        socket.destroy();
        return;
      }
      transmitting = true;
      socket.end(zpl, 'utf8', () => {
        flushed = true;
        socket.destroy();
      });
    });
    socket.once('close', () => {
      clearTimeout(deadline);
      if (!errorMessage && flushed) resolve();
      else if (transmitting) resolve({ state: 'unknown', message: errorMessage || 'The RAW connection closed during submission.' });
      else reject(new Error(errorMessage || 'The BOXP RAW port is unreachable.'));
    });
  });
}

export const windowsBoxp = {
  list: listWindowsPrinters,
  async check(target) {
    if (target.type === 'network') {
      await networkRequest(target);
      return { message: `RAW TCP port reachable at ${target.ip}:${target.port}.` };
    }
    const { spooler, printers } = await listWindowsPrinters();
    if (!spooler) throw new Error('The Windows Print Spooler is stopped.');
    const matched = printers.find((printer) => printer.name === target.name && /^USB\d+$/i.test(printer.portName));
    if (!matched) throw new Error('The selected BOXP ZPL USB queue is missing. Refresh the printer list.');
    if (!matched.present) throw new Error('The BOXP USB device is disconnected.');
    if (/Offline|Paused|PaperOut|Error/i.test(matched.status)) throw new Error(`Windows reports BOXP status: ${matched.status}.`);
    return { message: `${matched.name} is connected on ${matched.portName}.` };
  },
  async send(target, zpl) {
    if (target.type === 'network') {
      const result = await networkRequest(target, zpl);
      return result || { state: 'sent', message: 'RAW bytes sent over TCP. This connection does not report completion.' };
    }
    const folder = await mkdtemp(path.join(tmpdir(), 'groo-boxp-'));
    const prn = path.join(folder, 'job.prn');
    try {
      await writeFile(prn, zpl, 'utf8');
      const args = ['-NoProfile', '-NonInteractive', '-File', helper, '-PrinterName', target.name, '-FilePath', prn, '-BoxpExact'];
      try {
        const { stdout } = await exec('powershell.exe', args, { timeout: 16000, windowsHide: true });
        const id = stdout.match(/BOXP_ACCEPTED:(\d+)/)?.[1];
        if (id) return { state: 'accepted', spoolerId: Number(id), message: `Windows accepted BOXP job ${id}.` };
        return { state: 'unknown', message: 'Windows returned no BOXP job ID.' };
      } catch (error) {
        const id = error.stdout?.match(/BOXP_UNKNOWN:(\d+)/)?.[1];
        if (id) return { state: 'unknown', spoolerId: Number(id), message: `Check Windows job ${id} before printing again.` };
        const beforeSubmission = error.stderr?.match(/FAILED: (Printer .* is Offline\.|Printer .* is not installed|The BOXP USB device is disconnected\.|Windows did not accept a BOXP print job\.)[^\r\n]*/);
        if (beforeSubmission || error.code === 'ENOENT') {
          return { state: 'failed', message: beforeSubmission?.[0].replace('FAILED: ', '') || 'Windows PowerShell could not start.' };
        }
        return { state: 'unknown', message: 'The Windows helper did not confirm the job. Check the queue and labels.' };
      }
    } finally {
      await rm(folder, { recursive: true, force: true }).catch(() => {});
    }
  },
};

function authenticated(header, key) {
  const actual = Buffer.from(header || '');
  const expected = Buffer.from(`Bearer ${key}`);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function readBody(req) {
  if (req.headers['content-type'] !== 'application/json') {
    throw new Error('Expected an application/json request.');
  }
  if (Number(req.headers['content-length']) > maxBody) throw new Error('The BOXP job is too large.');
  const chunks = [];
  let length = 0;
  // Stop buffering on oversize while letting the response reach the browser.
  for await (const chunk of req) {
    length += chunk.length;
    if (length <= maxBody) chunks.push(chunk);
    if (length > maxBody) throw new Error('The BOXP job is too large.');
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export function createBoxpBridge({ key, origins, jobsDirectory, printer = windowsBoxp }) {
  const inFlight = new Set();
  let printing = false;
  return createServer({ requestTimeout: 15000, headersTimeout: 10000 }, async (req, res) => {
    const origin = req.headers.origin;
    const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin' };
    const reply = (status, body) => res.writeHead(status, headers).end(JSON.stringify(body));
    if (req.headers.host !== `127.0.0.1:${req.socket.localPort}` || !origins.has(origin)) {
      return reply(403, { error: 'This origin is not authorized to use the BOXP bridge.' });
    }
    headers['Access-Control-Allow-Origin'] = origin;
    if (req.method === 'OPTIONS') {
      headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
      headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
      headers['Access-Control-Allow-Private-Network'] = 'true';
      return res.writeHead(204, headers).end();
    }
    if (!authenticated(req.headers.authorization, key)) {
      return reply(401, { error: 'Pair this ERP browser with the local BOXP bridge.' });
    }

    try {
      if (req.url === '/printers' && req.method === 'GET') return reply(200, await printer.list());
      if (req.url === '/connection' && req.method === 'POST') {
        const target = boxpTarget(await readBody(req));
        return reply(200, await printer.check(target));
      }
      if (req.url?.startsWith('/jobs/') && req.method === 'GET') {
        const id = req.url.slice('/jobs/'.length);
        if (!jobIdPattern.test(id)) return reply(400, { error: 'Invalid BOXP job ID.' });
        if (inFlight.has(id)) return reply(200, { state: 'processing' });
        const record = await readFile(path.join(jobsDirectory, id), 'utf8').catch((error) => {
          if (error.code === 'ENOENT') return '{}';
          throw error;
        });
        return reply(200, { state: 'unknown', message: 'No completed response is available for this job.', ...JSON.parse(record) });
      }
      if (req.url !== '/jobs' || req.method !== 'POST') return reply(404, { error: 'Unknown BOXP bridge endpoint.' });

      const { jobId, target: rawTarget, zpl } = await readBody(req);
      if (!jobIdPattern.test(jobId)) return reply(400, { error: 'Invalid BOXP job ID.', state: 'failed' });
      const target = boxpTarget(rawTarget);
      const labels = validateBoxpZpl(zpl);
      const jobPath = path.join(jobsDirectory, jobId);
      if (inFlight.has(jobId)) return reply(200, { state: 'processing' });
      if (printing) return reply(409, { error: 'The BOXP bridge is processing another submission.', state: 'failed' });
      printing = true;
      try {
        // Persist an exclusive reservation before attempting any submission.
        try {
          await writeFile(jobPath, JSON.stringify({ state: 'unknown' }), { flag: 'wx' });
        } catch (error) {
          if (error.code === 'EEXIST') return reply(409, { state: 'unknown', error: 'This BOXP job ID has already been submitted.' });
          throw error;
        }
        inFlight.add(jobId);
        let result;
        try {
          await printer.check(target);
        } catch (error) {
          result = { state: 'failed', message: error.message };
        }
        if (!result) {
          try {
            result = await printer.send(target, zpl);
          } catch (error) {
            result = { state: 'unknown', message: error.message };
          }
        }
        const response = { ...result, labels, jobId };
        await writeFile(jobPath + '.tmp', JSON.stringify(response));
        await rename(jobPath + '.tmp', jobPath);
        return reply(200, response);
      } finally {
        printing = false;
        inFlight.delete(jobId);
      }
    } catch (error) {
      // Request validation errors occur before the spooler or network write.
      const ioFailure = Boolean(error.code);
      return reply(ioFailure ? 500 : 400, {
        error: ioFailure ? 'The BOXP bridge could not record a confirmed result.' : error.message,
        state: ioFailure ? 'unknown' : 'failed',
      });
    }
  });
}

async function start() {
  if (process.platform !== 'win32' || !process.env.LOCALAPPDATA) throw new Error('Run the BOXP bridge on the Windows printing workstation.');
  const folder = path.join(process.env.LOCALAPPDATA, 'GrooERP', 'BOXP');
  const jobsDirectory = path.join(folder, 'jobs');
  await mkdir(jobsDirectory, { recursive: true });
  const keyPath = path.join(folder, 'pairing-key');
  await writeFile(keyPath, randomBytes(24).toString('base64url'), { flag: 'wx' }).catch((error) => {
    if (error.code !== 'EEXIST') throw error;
  });
  const key = (await readFile(keyPath, 'utf8')).trim();
  if (!/^[a-zA-Z0-9_-]{32}$/.test(key)) throw new Error('The workstation BOXP pairing file is invalid.');
  const origins = new Set([BOXP_ORIGIN]);
  if (process.argv.includes('--allow-dev')) {
    origins.add('http://localhost:3000');
    origins.add('http://127.0.0.1:3000');
  }
  if (process.argv.includes('--copy-pairing-key')) {
    await exec('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      "Set-Clipboard -Value (Get-Content -Raw -LiteralPath (Join-Path $env:LOCALAPPDATA 'GrooERP\\BOXP\\pairing-key'))"], { windowsHide: true });
    console.log('Copied the local BOXP pairing key to the clipboard.');
    return;
  }
  for (const name of await readdir(jobsDirectory)) {
    if (!jobIdPattern.test(name)) continue;
    const file = path.join(jobsDirectory, name);
    if (Date.now() - (await stat(file)).mtimeMs > 7 * 86400000) await rm(file);
  }
  const server = createBoxpBridge({ key, origins, jobsDirectory });
  server.on('error', (error) => { console.error(`BOXP bridge failed: ${error.code || error.message}`); process.exitCode = 1; });
  server.listen(Number(endpoint.port), '127.0.0.1', () => console.log(`BOXP bridge listening on ${BOXP_BRIDGE}`));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  start().catch((error) => { console.error(error.message); process.exitCode = 1; });
}

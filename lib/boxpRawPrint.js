import { BOXP_BRIDGE, BOXP_QUEUE, boxpTarget, validateBoxpZpl } from './boxpPrintProtocol.mjs';

const settingsKey = 'groo_boxp_raw_settings';
const pendingKey = 'groo_boxp_pending_job';
const defaultSettings = { type: 'usb', name: BOXP_QUEUE, ip: '', port: 9100, key: '' };
let working = false;

export function loadBoxpSettings() {
  try { return { ...defaultSettings, ...JSON.parse(localStorage.getItem(settingsKey) || '{}') }; }
  catch { return { ...defaultSettings }; }
}

export function saveBoxpSettings(settings) {
  boxpTarget(settings);
  validateKey(settings.key);
  localStorage.setItem(settingsKey, JSON.stringify({
    type: settings.type, name: settings.name, ip: settings.ip, port: settings.port, key: settings.key.trim(),
  }));
}

function validateKey(key) {
  if (!/^[\w-]{32}$/.test(String(key || '').trim())) {
    throw new Error('Open BOXP Settings and paste the pairing key from the Windows workstation.');
  }
}

async function request(path, settings, body, timeoutMs = 18000) {
  validateKey(settings.key);
  let response;
  try {
    response = await fetch(BOXP_BRIDGE + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${settings.key.trim()}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      credentials: 'omit',
      redirect: 'error',
      targetAddressSpace: 'loopback',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const message = error.name === 'TimeoutError'
      ? 'The local BOXP bridge did not respond in time.'
      : 'Cannot reach the local BOXP bridge. Start it on this Windows PC and allow Local Network Access for the ERP in Chrome or Edge.';
    throw new Error(message);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw Object.assign(new Error(data?.error || 'The local BOXP bridge returned an invalid response.'), { state: data?.state });
  }
  return data;
}

export const detectBoxpPrinters = (settings) => request('/printers', settings);
export const testBoxpConnection = (settings) => request('/connection', settings, boxpTarget(settings));

export function pendingBoxpJob() {
  try { return localStorage.getItem(pendingKey) || ''; }
  catch { return ''; }
}

export function acknowledgeBoxpJob() {
  localStorage.removeItem(pendingKey);
}

export async function checkBoxpJob(settings) {
  const id = pendingBoxpJob();
  if (!id) return null;
  const result = await request('/jobs/' + encodeURIComponent(id), settings);
  if (['failed', 'accepted', 'sent'].includes(result.state)) acknowledgeBoxpJob();
  return { ...result, jobId: id };
}

export async function sendBoxpRaw(zpl, settings = loadBoxpSettings()) {
  if (working) return { success: false, error: 'A BOXP print request is already processing.' };
  working = true;
  let jobId;
  try {
    if (pendingBoxpJob()) {
      return { success: false, error: 'A previous BOXP job is unresolved. Check its status in BOXP Settings before printing again.' };
    }
    validateBoxpZpl(zpl);
    const target = boxpTarget(settings);
    await testBoxpConnection(settings);
    const id = crypto.randomUUID();
    localStorage.setItem(pendingKey, id);
    jobId = id;
    const result = await request('/jobs', settings, { jobId, target, zpl }, 38000);
    if (result.state === 'accepted' || result.state === 'sent') {
      acknowledgeBoxpJob();
      return { ...result, success: true, printerName: target.name || target.ip };
    }
    if (result.state === 'failed') {
      acknowledgeBoxpJob();
      return { success: false, error: result.message };
    }
    return { success: false, error: `${result.message || 'The BOXP job status is unknown.'} Check the queue before retrying. Job ${jobId}.` };
  } catch (error) {
    if (!jobId || error.state === 'failed') {
      if (jobId) acknowledgeBoxpJob();
      return { success: false, error: error.message };
    }
    return { success: false, error: `${error.message} The job may have reached the printer. Check job ${jobId} in BOXP Settings.` };
  } finally {
    working = false;
  }
}

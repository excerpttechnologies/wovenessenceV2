export const BOXP_ORIGIN = 'https://erp.wovenessence.in';
export const BOXP_BRIDGE = 'http://127.0.0.1:17843';
export const BOXP_QUEUE = 'BOXP BP 4304e (300 dpi) - ZPL';
export const MAX_BOXP_ZPL = 1024 * 1024;
export const MAX_BOXP_LABELS = 1000;

export function privatePrinterIp(value) {
  if (!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(value)) return false;
  const parts = value.split('.').map(Number);
  if (parts.join('.') !== value || parts.some((part) => part > 255)) return false;
  const [a, b] = parts;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

export function boxpTarget(value = {}) {
  if (value.type === 'network') {
    const ip = String(value.ip || '').trim();
    const port = Number(value.port);
    if (!privatePrinterIp(ip) || !Number.isInteger(port) || port < 1024 || port > 65535) {
      throw new Error('Enter the BOXP private IPv4 address and RAW port (normally 9100).');
    }
    return { type: 'network', ip, port };
  }
  const name = String(value.name || '').trim();
  if (value.type !== 'usb' || !name || name.length > 200 || /[\x00-\x1f]/.test(name)) {
    throw new Error('Select the installed Windows BOXP queue.');
  }
  return { type: 'usb', name };
}

const commands = {
  XA: /^$/, XZ: /^$/, SZ: /^2$/, JM: /^A$/, MC: /^Y$/, PM: /^N$/,
  PW: /^\d{1,4}$/, LL: /^\d{1,4}$/, MT: /^T$/, MN: /^M$/, MM: /^T$/,
  MD: /^(?:[0-9]|[12][0-9]|30)$/, PR: /^[2-6]$/, JZ: /^Y$/, LH: /^0,0$/, LR: /^N$/, CI: /^0$/,
  FO: /^\d{1,4},\d{1,4}$/, FT: /^\d{1,4},\d{1,4}$/,
  BY: /^[1-6]$/, BC: /^[RN],\d{1,3},N,N(?:,N)?$/,
  A0: /^[RN],\d{1,3},\d{1,3}$/, FB: /^\d{1,4},[1-3],\d{1,2},[CLR]$/,
  GB: /^\d{1,4},[1-4],[1-4]$/, FD: /^[^\x00-\x08\x0b\x0c\x0e-\x1f\x7f]{0,350}$/u, FS: /^$/,
  PQ: /^([1-9]\d{0,3}),0,1,Y$/,
};

export function validateBoxpZpl(value) {
  if (typeof value !== 'string' || !value.startsWith('^XA') || value.length > MAX_BOXP_ZPL || value.includes('~')) {
    throw new Error('Expected a BOXP 90 x 68 mm ZPL job.');
  }
  let labels = 0;
  let active = false;
  let fields = 0;
  let block = 0;
  let copies = 0;
  for (const token of value.slice(1).split('^')) {
    const code = token.slice(0, 2);
    const arg = token.slice(2).replace(/[\r\n]+$/, '');
    if (!Object.hasOwn(commands, code) || !commands[code].test(arg)) {
      throw new Error('The print job contains a command outside the BOXP label format.');
    }
    if (code === 'XA') {
      if (active) throw new Error('Invalid BOXP job boundary.');
      active = true;
      fields = 0;
      copies = 0;
      block++;
    } else if (!active) {
      throw new Error('Invalid BOXP job boundary.');
    } else if (code === 'BC') fields++;
    else if (code === 'PQ') {
      if (copies) throw new Error('A BOXP label contains more than one quantity command.');
      copies = Number(arg.split(',')[0]);
    } else if (code === 'XZ') {
      if (block > 1 && (fields !== 1 || !copies)) throw new Error('A BOXP label is missing its barcode or quantity.');
      if (block === 1 && (fields || copies)) throw new Error('The BOXP job is missing its setup block.');
      labels += copies;
      if (labels > MAX_BOXP_LABELS) throw new Error(`Print up to ${MAX_BOXP_LABELS} BOXP labels per job.`);
      active = false;
    }
  }
  if (active || labels < 1) throw new Error('The BOXP job has no complete labels.');
  return labels;
}

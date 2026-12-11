'use client';

import { useEffect, useState } from 'react';
import {
  acknowledgeBoxpJob, checkBoxpJob, detectBoxpPrinters, loadBoxpSettings,
  pendingBoxpJob, saveBoxpSettings, sendBoxpRaw, testBoxpConnection,
} from '@/lib/boxpRawPrint';
import { generateTestPrn } from '@/lib/zpl90x68';

export default function BoxpTransportSettings({ labelConfig }) {
  const [cfg, setCfg] = useState(null);
  const [detected, setDetected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);
  const [pending, setPending] = useState(false);
  const [canAcknowledge, setCanAcknowledge] = useState(false);
  useEffect(() => {
    setCfg(loadBoxpSettings());
    setPending(Boolean(pendingBoxpJob()));
  }, []);
  if (!cfg) return null;
  const update = (key, value) => {
    setCfg((previous) => ({ ...previous, [key]: value }));
    setStatus(null);
  };
  async function run(action) {
    setBusy(true);
    setStatus(null);
    try {
      setStatus({ message: await action(), ok: true });
    } catch (error) {
      setStatus({ message: error.message, ok: false });
    } finally {
      setBusy(false);
      setPending(Boolean(pendingBoxpJob()));
    }
  }
  async function refresh() {
    const result = await detectBoxpPrinters(cfg);
    setDetected(result);
    const queue = result.printers.find((entry) => entry.present && /^USB\d+$/i.test(entry.portName));
    setCfg((previous) => {
      if (previous.type === 'usb' && queue && !result.printers.some((entry) => entry.name === previous.name)) {
        return { ...previous, name: queue.name };
      }
      return previous;
    });
    return result.spooler ? `Bridge connected. Windows found ${result.printers.length} BOXP ZPL queue(s).`
      : 'Bridge connected. The Windows Print Spooler is stopped.';
  }
  const fillNetworkQueue = (name) => {
    const queue = detected?.printers.find((entry) => entry.name === name);
    if (queue?.ip && queue.port) {
      setCfg((previous) => ({ ...previous, ip: queue.ip, port: queue.port }));
      setStatus(null);
    }
  };

  return (
    <section className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/50 p-3.5">
      <div>
        <h4 className="font-semibold text-slate-800">BOXP RAW connection</h4>
        <p className="text-xs text-slate-600">BP 4304E · ZPL · 300 DPI · 90 × 68 mm</p>
      </div>
      <p className="text-xs text-slate-600">
        Start the BOXP bridge on this Windows PC with <code>npm run print:boxp</code>.
        Copy the pairing key with <code>npm run print:boxp:pair</code>, paste it below and allow Local Network Access when prompted.
      </p>
      <label className="block text-xs">Workstation pairing key
        <input type="password" autoComplete="off" className="f-input" value={cfg.key} onChange={(e) => update('key', e.target.value)} />
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-xs">Connection
          <select className="f-input" value={cfg.type} onChange={(e) => update('type', e.target.value)}>
            <option value="usb">USB</option>
            <option value="network">Network RAW</option>
          </select>
        </label>
        {cfg.type === 'usb' ? (
          <label className="text-xs">Windows printer name
            <input className="f-input" list="boxp-windows-queues" value={cfg.name} onChange={(e) => update('name', e.target.value)} />
            <datalist id="boxp-windows-queues">
              {detected?.printers.filter((p) => /^USB\d+$/i.test(p.portName)).map((p) => (
                <option value={p.name} key={p.name}>{p.portName} · {p.present ? 'connected' : 'disconnected'}</option>
              ))}
            </datalist>
          </label>
        ) : (
          <>
            <label className="text-xs">Private printer IPv4 address
              <input className="f-input" inputMode="decimal" value={cfg.ip} onChange={(e) => update('ip', e.target.value)} />
            </label>
            <label className="text-xs">RAW port
              <input className="f-input" type="number" min="1024" max="65535" value={cfg.port} onChange={(e) => update('port', e.target.value)} />
            </label>
            {detected?.printers.some((p) => p.ip) && (
              <label className="text-xs">Use detected network queue
                <select className="f-input" value="" onChange={(e) => fillNetworkQueue(e.target.value)}>
                  <option value="">Select a queue</option>
                  {detected.printers.filter((p) => p.ip).map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
                </select>
              </label>
            )}
          </>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" disabled={busy} onClick={() => run(refresh)}>{detected ? 'Refresh Printer List' : 'Detect Printer'}</button>
        <button type="button" className="btn" disabled={busy} onClick={() => run(async () => (await testBoxpConnection(cfg)).message)}>Test Connection</button>
        <button type="button" className="btn" disabled={busy || pending} onClick={() => run(async () => {
          const result = await sendBoxpRaw(generateTestPrn(1, labelConfig), cfg);
          if (!result.success) throw new Error(result.error);
          return result.message;
        })}>Print Test Label</button>
        <button type="button" className="btn bg-brand text-white" disabled={busy} onClick={() => run(async () => {
          saveBoxpSettings(cfg);
          return 'BOXP connection settings saved for this browser.';
        })}>Save Connection Settings</button>
        {pending && (
          <button type="button" className="btn" disabled={busy} onClick={() => run(async () => {
            const detail = await checkBoxpJob(cfg);
            setCanAcknowledge(detail?.state === 'unknown');
            return detail?.message || 'The bridge is still processing the job.';
          })}>Check Last Job</button>
        )}
        {pending && canAcknowledge && (
          <button type="button" className="btn" disabled={busy} onClick={() => run(async () => {
            acknowledgeBoxpJob();
            setCanAcknowledge(false);
            return 'The job was cleared for manual retry after your inspection.';
          })}>I checked the queue and labels</button>
        )}
      </div>
      {busy && <p role="status" className="text-xs text-slate-600">Checking the local BOXP bridge…</p>}
      {status && <p role="status" className={status.ok ? 'text-xs text-slate-700' : 'text-xs text-red-700'}>{status.message}</p>}
    </section>
  );
}

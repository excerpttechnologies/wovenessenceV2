'use client';

import { useEffect, useState } from 'react';

const defaults = { enabled: false, autoEinvoice: true, autoEwayBill: true, exemptEinvoice: false };
const fields = [['legalName', 'Registered legal name'], ['tradeName', 'Trade name'], ['address', 'Registered address'],
  ['city', 'City'], ['pin', 'PIN code'], ['turnoverCrore', 'Highest applicable aggregate turnover (₹ crore)']];
const toggles = [['enabled', 'Enable GSTZen for this GSTIN'], ['autoEinvoice', 'Automatically generate e-invoices'],
  ['autoEwayBill', 'Automatically generate E-Way Bills'], ['exemptEinvoice', 'Seller is exempt from e-invoicing']];

export default function GstzenSettingsPage() {
  const [config, setConfig] = useState(null);
  const [gstin, setGstin] = useState('');
  const [form, setForm] = useState(defaults);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch('/api/gstzen', { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not load GSTZen settings.');
    setConfig(data);
    return data;
  }

  useEffect(() => {
    load().catch(error => setMessage(error.message));
  }, []);

  function select(value) {
    setGstin(value);
    setForm({ ...defaults, ...config.registrations.find(row => row._id === value) });
    setMessage('');
  }

  async function submit(action) {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/gstzen', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, action, gstin }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      const updated = await load();
      if (action === 'save') setForm({ ...defaults, ...updated.registrations.find(row => row._id === gstin) });
      else setForm(current => ({ ...current, connectionStatus: updated.registrations.find(row => row._id === gstin)?.connectionStatus }));
      setMessage(data.message);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="card">
    <div className="card-head"><h1 className="card-title">GSTZen</h1></div>
    <div className="card-body space-y-4">
      {config && <>
        <p>{config.environment === 'sandbox' ? 'Sandbox' : 'Production'} · Submissions {config.enabled ? 'enabled' : 'disabled'} · API token {config.tokenConfigured ? 'configured (••••••••)' : 'missing'}</p>
        <label className="block">Business and location
          <select className="input block" value={gstin} onChange={event => select(event.target.value)} disabled={busy}>
            <option value="">Select a GST registration</option>
            {[...new Set(config.businesses.map(row => row.gstin))].map(value => <option key={value} value={value}>
              {[...new Set(config.businesses.filter(row => row.gstin === value).map(row => row.business))].join(', ')} · {value}
            </option>)}
          </select>
        </label>
        {gstin && <form className="max-w-3xl space-y-4" onSubmit={event => { event.preventDefault(); submit('save'); }}>
          <p>GSTIN {gstin} · State code {gstin.slice(0, 2)} · {form.connectionStatus === 'ACCOUNT_AUTHENTICATED'
            ? 'Account verified' : form.connectionStatus === 'ENDPOINT_REACHABLE' ? 'GSTZen reachable' : 'Connection untested'}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map(([key, label]) => <label key={key}>{label}
              <input className="input block w-full" required={key !== 'tradeName'} type={key === 'turnoverCrore' ? 'number' : 'text'}
                min={key === 'turnoverCrore' ? 0 : undefined} step={key === 'turnoverCrore' ? 'any' : undefined}
                value={form[key] ?? ''} onChange={event => setForm({ ...form, [key]: event.target.value })} />
            </label>)}
          </div>
          {toggles.map(([key, label]) => <label key={key} className="block">
            <input type="checkbox" checked={Boolean(form[key])} onChange={event => setForm({ ...form, [key]: event.target.checked })} /> {label}
          </label>)}
          <label className="block">Existing E-Way Bill number (optional account test)
            <input className="input block" inputMode="numeric" maxLength={12} value={form.verificationEwbNo || ''}
              onChange={event => setForm({ ...form, verificationEwbNo: event.target.value })} />
          </label>
          <div className="flex gap-2">
            <button type="button" className="btn btn-outline" disabled={busy || !config.tokenConfigured} onClick={() => submit('test')}>Test Connection</button>
            <button className="btn btn-primary" disabled={busy}>Save Configuration</button>
          </div>
        </form>}
      </>}
      {message && <p role="status">{message}</p>}
    </div>
  </section>;
}

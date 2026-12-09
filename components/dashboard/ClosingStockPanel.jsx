'use client';
import { useEffect, useMemo, useState } from 'react';
import { useScope } from '@/components/ScopeContext';
import styles from './dashboard.module.css';

/* CLOSING STOCK ANALYSIS - live barcodeLabel IN_STOCK rows valued at cost
   (finalNet || purRate), grouped by the ERP product-group tree. Fetches
   /api/dashboard/closing-stock; every filter re-queries server-side. */

const inr = (v) => '₹' + (Number(v) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const num = (v) => (Number(v) || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });

export default function ClosingStockPanel() {
  const { business, location } = useScope();
  const [opts, setOpts] = useState({ groups: [], subGroups: [], suppliers: [] });
  const [groupId, setGroupId] = useState('');
  const [subGroupId, setSubGroupId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [asOf, setAsOf] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const qs = useMemo(() => {
    const p = new URLSearchParams();
    if (business) p.set('business', business);
    if (location) p.set('location', location);
    if (groupId) p.set('groupId', groupId);
    if (subGroupId) p.set('subGroupId', subGroupId);
    if (supplierId) p.set('supplierId', supplierId);
    if (asOf) p.set('asOf', asOf);
    return p.toString();
  }, [business, location, groupId, subGroupId, supplierId, asOf]);

  useEffect(() => {
    fetch('/api/dashboard/closing-stock?' + qs, { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || 'Closing stock could not be loaded.');
        setOpts(d.options || opts);
        setData(d);
        setError('');
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qs]);

  useEffect(() => { setLoading(true); }, [qs]);

  const sel = 'f-input';
  return (
    <section className={styles.card}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <h2 className={styles.sectionTitle} style={{ margin: 0 }}>Closing Stock Analysis</h2>
        <span style={{ fontSize: 12, color: 'var(--muted, #5a6b82)' }}>
          {asOf ? 'As of ' + asOf : 'Current stock position'} · valued at cost
        </span>
      </header>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', padding: '8px 0' }}>
        <select className={sel} value={groupId} onChange={(e) => { setGroupId(e.target.value); setSubGroupId(''); }}>
          <option value="">All Groups</option>
          {opts.groups.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
        </select>
        <select className={sel} value={subGroupId} onChange={(e) => setSubGroupId(e.target.value)}>
          <option value="">All Sub Groups</option>
          {opts.subGroups.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
        </select>
        <select className={sel} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
          <option value="">All Suppliers</option>
          {opts.suppliers.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <input className={sel} type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} title="As-of date (blank = now)" />
        {asOf && <button type="button" className="btn" onClick={() => setAsOf('')}>Now</button>}
      </div>

      {error ? <div className={styles.actionError} role="alert">{error}</div> : null}
      {loading && !data ? <div style={{ padding: 12, fontSize: 12, color: 'var(--muted, #5a6b82)' }}>Loading closing stock…</div> : null}

      {data ? (
        <>
          <div style={{ display: 'flex', gap: 16, padding: '4px 0 10px', flexWrap: 'wrap' }}>
            <span><b>{num(data.grandTotal.qty)}</b> <span style={{ fontSize: 12, color: 'var(--muted, #5a6b82)' }}>Qty</span></span>
            <span><b>{inr(data.grandTotal.value)}</b> <span style={{ fontSize: 12, color: 'var(--muted, #5a6b82)' }}>Closing Value</span></span>
            <span><b>{inr(data.grandTotal.avgValue)}</b> <span style={{ fontSize: 12, color: 'var(--muted, #5a6b82)' }}>Avg Value</span></span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="dt" style={{ width: '100%' }}>
              <thead>
                <tr>
                  <th>Group Name</th>
                  <th className="text-right">Closing Value</th>
                  <th className="text-right">Closing Qty</th>
                  <th className="text-right">Average Value</th>
                </tr>
              </thead>
              <tbody>
                {(data.groups || []).map((g) => (
                  <tr key={g.group}>
                    <td>{g.group}</td>
                    <td className="text-right">{inr(g.value)}</td>
                    <td className="text-right">{num(g.qty)}</td>
                    <td className="text-right">{inr(g.avgValue)}</td>
                  </tr>
                ))}
                <tr style={{ fontWeight: 700 }}>
                  <td>Grand Total</td>
                  <td className="text-right">{inr(data.grandTotal.value)}</td>
                  <td className="text-right">{num(data.grandTotal.qty)}</td>
                  <td className="text-right">{inr(data.grandTotal.avgValue)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </section>
  );
}

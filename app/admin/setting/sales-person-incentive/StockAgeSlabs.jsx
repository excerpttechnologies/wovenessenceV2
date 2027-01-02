'use client';

import { useEffect, useRef, useState } from 'react';
import MultiSelect from '@/components/MultiSelect';
import { useOptions } from '@/components/useOptions';
import { useScope } from '@/components/ScopeContext';
import { validateStockAgeSlabs } from '@/lib/salesIncentiveAge';

const endpoint = '/api/sales-incentive/slabs';

export default function StockAgeSlabs() {
  const { business, businesses } = useScope();
  const [selected, setSelected] = useState(null);
  const [locationId, setLocationId] = useState('');
  const businessId = selected ?? business ?? '';
  const locations = useOptions('companylocations', '', Boolean(businessId), { business: businessId });

  return (
    <section className="card">
      <div className="card-head"><span className="card-title">Stock Age Incentive Slabs</span></div>
      <div className="card-body space-y-4">
        <div className="grid max-w-2xl gap-3 sm:grid-cols-2">
          <div className="text-[13px]"><span className="mb-1 block">Company</span>
            <MultiSelect mode="single" options={businesses || []} value={businessId} placeholder="Select Company"
              onChange={(id) => { setSelected(id || ''); setLocationId(''); }} />
          </div>
          <div className="text-[13px]"><span className="mb-1 block">Location</span>
            <MultiSelect mode="single" options={[{ value: '', label: 'Company-wide' }, ...locations.options]}
              value={locationId} disabled={!businessId} onChange={(id) => setLocationId(id || '')}
              placeholder="Company-wide" loading={locations.loading} error={locations.error} />
          </div>
        </div>
        {businessId && <SlabEditor key={`${businessId}:${locationId}`} businessId={businessId} locationId={locationId} />}
      </div>
    </section>
  );
}

function SlabEditor({ businessId, locationId }) {
  const [loaded, setLoaded] = useState(null);
  const [rows, setRows] = useState([]);
  const [validFrom, setValidFrom] = useState('');
  const [validTo, setValidTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);
  const nextId = useRef(0);

  const draft = (slab) => ({
    id: nextId.current++, minAge: slab?.minAge ?? '', maxAge: slab?.maxAge ?? '',
    incentivePercentage: slab?.incentivePercentage ?? '', noMaximumStockAge: slab?.maxAge === null,
  });

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    fetch(`${endpoint}?${new URLSearchParams({ business: businessId, location: locationId })}`, { signal: controller.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load incentive slabs.');
        if (controller.signal.aborted) return;
        setLoaded(data);
        setRows((data.scheme?.stockAgeSlabs || []).map(draft));
        setValidFrom(data.scheme?.validFrom || '');
        setValidTo(data.scheme?.validTo || '');
      })
      .catch((error) => { if (!controller.signal.aborted) setError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [businessId, locationId, reload]);

  function change(id, field, value) {
    setRows((current) => current.map((row) => row.id === id ? { ...row, [field]: value } : row));
  }

  async function save(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      validateStockAgeSlabs(rows);
      if (validFrom && validTo && validFrom > validTo) throw new Error('Valid To must be on or after Valid From.');
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ business: businessId, location: locationId, revision: loaded.scheme?.revision || 0,
          validFrom, validTo, stockAgeSlabs: rows }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save incentive slabs.');
      setLoaded({ ...loaded, scheme: data.scheme });
      setRows(data.scheme.stockAgeSlabs.map(draft));
      setNotice('Stock age slabs saved.');
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  const preview = loaded?.migrationPreview;
  const persisted = loaded?.scheme?.stockAgeSlabs || [];

  return (
    <div className="space-y-4 text-[13px]">
      <p className="text-inkmuted">Stock age is calculated dynamically from the original stock ageing date to the current sale date. The configured incentive percentage applies when the stock age falls within this range.</p>
      {loading && <p role="status">Loading stock age slabs…</p>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {notice && <p role="status" className="text-green-700">{notice}</p>}
      {error && <button type="button" className="btn" onClick={() => setReload((value) => value + 1)} disabled={loading || saving}>Reload saved slabs</button>}
      {loaded && !loading && <>
        {!loaded.canSaveScope && <p>Select a location to edit the slabs for that location.</p>}
        <form onSubmit={save}>
          <fieldset disabled={saving || !loaded.canSaveScope} className="space-y-3">
            <div className="grid max-w-lg gap-3 sm:grid-cols-2">
              <label>Scheme Valid From <input type="date" className="f-input mt-1" value={validFrom} onChange={(e) => setValidFrom(e.target.value)} /></label>
              <label>Scheme Valid To <input type="date" className="f-input mt-1" value={validTo} onChange={(e) => setValidTo(e.target.value)} /></label>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-[13px]">
                <thead><tr className="border-b border-line text-inkmuted">
                  <th className="p-2">Stock Age From (Days)</th><th className="p-2">Stock Age To (Days)</th>
                  <th className="p-2">No Maximum Age</th><th className="p-2">Incentive Percentage</th><th />
                </tr></thead>
                <tbody>{rows.map((row, index) => <tr key={row.id} className="border-b border-line">
                  <td className="p-2"><input aria-label={`Slab ${index + 1} minimum age`} type="number" required min="0" step="1" className="f-input"
                    value={row.minAge} onChange={(e) => change(row.id, 'minAge', e.target.value)} /></td>
                  <td className="p-2"><input aria-label={`Slab ${index + 1} maximum age`} type="number" required min={row.minAge || 0} step="1" className="f-input"
                    disabled={row.noMaximumStockAge} value={row.noMaximumStockAge ? '' : row.maxAge} onChange={(e) => change(row.id, 'maxAge', e.target.value)} /></td>
                  <td className="p-2"><input aria-label={`Slab ${index + 1} no maximum age`} type="checkbox" checked={row.noMaximumStockAge}
                    onChange={(e) => change(row.id, 'noMaximumStockAge', e.target.checked)} /></td>
                  <td className="p-2"><input aria-label={`Slab ${index + 1} percentage`} type="number" required min="0.01" max="100" step="0.01" className="f-input"
                    value={row.incentivePercentage} onChange={(e) => change(row.id, 'incentivePercentage', e.target.value)} /></td>
                  <td className="p-2"><button type="button" className="btn" aria-label={`Remove slab ${index + 1}`} onClick={() => setRows(rows.filter((entry) => entry.id !== row.id))}>Remove</button></td>
                </tr>)}</tbody>
              </table>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn" disabled={rows.length >= 100} onClick={() => setRows([...rows, draft()])}>Add Slab</button>
              <button type="submit" className="btn btn-primary">{saving ? 'Saving…' : 'Save Slabs'}</button>
            </div>
          </fieldset>
        </form>
        <div>
          <h3 className="mb-1 font-semibold">Saved Slabs</h3>
          {persisted.length ? <ul className="flex flex-wrap gap-2">
            {persisted.map((slab) => <li key={slab.minAge} className="rounded border border-line px-2 py-1">
              {slab.maxAge === null ? `${slab.minAge}+ days` : `${slab.minAge}–${slab.maxAge} days`} · {slab.incentivePercentage}%
            </li>)}
          </ul> : <p className="text-inkmuted">No slabs saved for this scope.</p>}
        </div>
        {preview && <details className="rounded border border-line p-2">
          <summary className="cursor-pointer font-semibold">Migration Preview</summary>
          <p className="mt-2">{preview.assignments} existing barcode assignments. {preview.fixedDateCount} stored fixed-date configurations. To adopt dynamic ranges, review the existing assignments and explicitly save new slabs.</p>
          {preview.fixedDateRows.length > 0 && <ul className="mt-2 space-y-1">
            {preview.fixedDateRows.map((row, i) => <li key={`${row.barcodeNo}-${i}`}>
              {row.barcodeNo || 'Unlabeled barcode'} · {row.createdFrom || row.stockFrom || row.stockCreatedFrom || 'Any start'} to {row.createdTo || row.stockTo || row.stockCreatedTo || 'Any end'} · {row.type === 'percent' ? `${row.amount}%` : `Rs. ${row.amount}`}
            </li>)}
          </ul>}
        </details>}
      </>}
    </div>
  );
}

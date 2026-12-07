'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from '@/components/Icon';

/* MASTER DATA SCOPE - one Universal / Location Based control per master.

   This is NOT the role matrix above it. The role matrix answers "what may this
   role do"; this answers "is this master's data shared across the business's
   locations, or does each record belong to specific ones". They are
   independent on purpose - Contacts can be Universal while a user with no
   Contacts Read still sees nothing.

   Every module has its own row and its own saved setting. Changing Contacts
   never touches Items, Suppliers or anything else: each row posts its own
   module key to /api/master-data-scope.

   A scope change can affect existing records, so the toggle never saves on
   click. It opens a confirmation that shows what is stored now and what the
   conversion would do to those records, and only then writes. */

const SCOPE_UNIVERSAL = 'universal';
const SCOPE_LOCATION = 'location';

const SCOPE_TEXT = {
  [SCOPE_UNIVERSAL]: 'Universal - shared across business locations',
  [SCOPE_LOCATION]: 'Location Based - restricted to assigned locations',
};

function ScopeToggle({ value, onChange, disabled }) {
  return (
    <div className="inline-flex overflow-hidden rounded border border-line">
      <button
        type="button"
        disabled={disabled}
        className={'px-2.5 py-1 text-[11.5px] font-semibold transition-colors '
          + (value === SCOPE_UNIVERSAL
            ? 'bg-brand text-white'
            : 'bg-white text-inkmuted hover:bg-[#f5f8fd]')}
        onClick={() => value !== SCOPE_UNIVERSAL && onChange(SCOPE_UNIVERSAL)}
      >
        UNIVERSAL
      </button>
      <button
        type="button"
        disabled={disabled}
        className={'border-l border-line px-2.5 py-1 text-[11.5px] font-semibold transition-colors '
          + (value === SCOPE_LOCATION
            ? 'bg-brand text-white'
            : 'bg-white text-inkmuted hover:bg-[#f5f8fd]')}
        onClick={() => value !== SCOPE_LOCATION && onChange(SCOPE_LOCATION)}
      >
        LOCATION BASED
      </button>
    </div>
  );
}

export default function MasterDataScopePanel({ scope }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [flash, setFlash] = useState(null);
  const [search, setSearch] = useState('');

  /* null = dialog shut */
  const [dialog, setDialog] = useState(null);

  const business = scope.business || '';

  const load = useCallback(async () => {
    if (!scope.businessReady || !business) { setRows([]); return; }
    setLoading(true);
    setFlash(null);
    try {
      const r = await fetch('/api/master-data-scope?business=' + encodeURIComponent(business), { cache: 'no-store' });
      const d = await r.json();
      if (!r.ok) {
        setRows([]);
        setFlash({ type: 'err', msg: d.error || Object.values(d.errors || {})[0] || 'Could not load the master data scope settings.' });
        return;
      }
      setRows(Array.isArray(d.rows) ? d.rows : []);
    } catch {
      setRows([]);
      setFlash({ type: 'err', msg: 'Could not load the master data scope settings.' });
    } finally {
      setLoading(false);
    }
  }, [business, scope.businessReady]);

  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => (row.label + ' ' + row.group + ' ' + row.key).toLowerCase().includes(q));
  }, [rows, search]);

  const summary = useMemo(() => ({
    universal: rows.filter((r) => r.scope === SCOPE_UNIVERSAL).length,
    location: rows.filter((r) => r.scope === SCOPE_LOCATION).length,
    records: rows.reduce((n, r) => n + (r.total || 0), 0),
  }), [rows]);

  /* Opening the dialog reads what a change would touch BEFORE anything is
     written - the admin sees the numbers the migration will act on. */
  async function openDialog(row, targetScope) {
    setFlash(null);
    setDialog({
      row, targetScope, preview: null, loading: true, busy: false, error: '',
      strategy: targetScope === SCOPE_LOCATION ? 'keep-universal' : '',
      locationId: '',
    });
    try {
      const r = await fetch(
        `/api/master-data-scope?business=${encodeURIComponent(business)}&module=${encodeURIComponent(row.key)}`,
        { cache: 'no-store' },
      );
      const d = await r.json();
      if (!r.ok || !d.preview) {
        setDialog((cur) => (cur ? { ...cur, loading: false, error: d.error || 'Could not preview that change.' } : cur));
        return;
      }
      setDialog((cur) => (cur ? {
        ...cur,
        loading: false,
        preview: d.preview,
        locationId: cur.locationId || (d.preview.locations[0]?.id || ''),
      } : cur));
    } catch {
      setDialog((cur) => (cur ? { ...cur, loading: false, error: 'Could not preview that change.' } : cur));
    }
  }

  async function save() {
    if (!dialog) return;
    setDialog((cur) => (cur ? { ...cur, busy: true, error: '' } : cur));
    try {
      const r = await fetch('/api/master-data-scope', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          business,
          module: dialog.row.key,
          scope: dialog.targetScope,
          strategy: dialog.strategy,
          locationId: dialog.locationId,
        }),
      });
      const d = await r.json();
      if (!r.ok) {
        setDialog((cur) => (cur ? {
          ...cur,
          busy: false,
          error: d.error || Object.values(d.errors || {})[0] || 'Could not save that setting.',
        } : cur));
        return;
      }
      setDialog(null);
      setFlash({
        type: 'ok',
        msg: dialog.row.label + ' is now ' + (dialog.targetScope === SCOPE_UNIVERSAL ? 'Universal' : 'Location Based')
          + (d.migration?.updated ? ` - ${d.migration.updated} existing record(s) converted.` : '.'),
      });
      load();
    } catch {
      setDialog((cur) => (cur ? { ...cur, busy: false, error: 'Could not save that setting.' } : cur));
    }
  }

  const noBusiness = scope.businessReady && !business;

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <div className="mr-2">
          <div className="text-[15px] font-bold">Master data scope</div>
          <div className="text-[12px] text-inkmuted">
            Whether each master&apos;s records are shared across this business&apos;s locations or belong to specific ones.
            One setting per master - changing one never changes another.
          </div>
        </div>
        <span className="flex-1" />
        <input
          className="f-input h-8 w-full max-w-[240px]"
          placeholder="Search a master"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button type="button" className="btn h-8 px-3 text-[12px]" onClick={load} disabled={loading || !business}>
          <Icon name="refresh" size={12} /> Refresh
        </button>
      </div>

      <div className="note-box mb-3 text-[12px]">
        <b>Universal</b> - one set of records, available in every authorized location of this business.{' '}
        <b>Location Based</b> - each record is available only in the locations it is assigned to.
        Neither setting changes a user&apos;s permissions: a role without Read on a master sees nothing either way.
        Records are never duplicated or deleted by a scope change.
      </div>

      {flash && (
        <div className={'mb-3 rounded border px-3 py-2 text-[13px] '
          + (flash.type === 'ok'
            ? 'border-green-300 bg-green-50 text-green-800'
            : 'border-danger bg-[#fdf1f1] text-danger')}
        >
          {flash.msg}
        </div>
      )}

      {noBusiness && (
        <div className="mb-3 rounded border border-warnyellow bg-[#fffbe9] px-3 py-2 text-[13px]">
          Select a business in the top bar - master data scope is saved against one.
        </div>
      )}

      {!noBusiness && (
        <>
          <div className="mb-2 flex flex-wrap items-center gap-2 text-[12px] text-inkmuted">
            <span className="pill pill-blue">{summary.universal} universal</span>
            <span className="pill pill-grey">{summary.location} location based</span>
            <span>{summary.records.toLocaleString('en-IN')} records across {rows.length} masters</span>
            {loading && <span>Loading...</span>}
          </div>

          <div className="overflow-x-auto">
            <table className="dt">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Master Module</th>
                  <th>Group</th>
                  <th className="text-right">Records</th>
                  <th>Data Scope</th>
                  <th className="text-center">Locations Covered</th>
                  <th>Status</th>
                  <th className="text-center">Action</th>
                </tr>
              </thead>
              <tbody>
                {loading && <tr><td colSpan={8} className="dt-empty">Loading...</td></tr>}

                {!loading && !shown.length && (
                  <tr><td colSpan={8} className="dt-empty">
                    {rows.length ? 'No master matches that search.' : 'No master data modules found.'}
                  </td></tr>
                )}

                {!loading && shown.map((row, i) => (
                  <tr key={row.key}>
                    <td className="text-center">{i + 1}</td>
                    <td className="whitespace-nowrap font-semibold">{row.label}</td>
                    <td className="whitespace-nowrap text-[12px] text-inkmuted">{row.group}</td>
                    <td className="text-right tabular-nums">{row.total.toLocaleString('en-IN')}</td>
                    <td>
                      <ScopeToggle
                        value={row.scope}
                        onChange={(next) => openDialog(row, next)}
                      />
                      <div className="mt-1 text-[11px] text-inkmuted">{SCOPE_TEXT[row.scope]}</div>
                    </td>
                    <td className="text-center">
                      {row.scope === SCOPE_LOCATION
                        ? `${row.locationsCovered} / ${row.locations}`
                        : `${row.locations} / ${row.locations}`}
                    </td>
                    <td className="whitespace-nowrap">
                      <span className={'pill ' + (row.configured ? 'pill-blue' : 'pill-grey')}>
                        {row.configured ? 'Custom' : 'Default'}
                      </span>
                      {row.legacy > 0 && (
                        <div className="mt-1 text-[11px] text-inkmuted">{row.legacy} unassigned</div>
                      )}
                    </td>
                    <td className="text-center whitespace-nowrap">
                      <button
                        type="button"
                        className="btn h-7 px-3 text-[12px]"
                        onClick={() => openDialog(row, row.scope)}
                      >
                        <Icon name="pencil" size={12} /> Configure
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-2 text-[12px] text-inkmuted">
            Scope is per business. A Universal master is never shared with another business, and a
            Location Based master still obeys the selected business and the user&apos;s assigned locations.
          </div>
        </>
      )}

      {/* ================================================== CONFIRM DIALOG === */}
      {dialog && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
          onMouseDown={() => !dialog.busy && setDialog(null)}
        >
          <div
            className="my-10 w-full max-w-[560px] rounded-lg bg-white shadow-xl"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-line px-5 py-3">
              <span className="card-title">Master data scope - {dialog.row.label}</span>
              <span className="flex-1" />
              <button type="button" className="btn" disabled={dialog.busy} onClick={() => setDialog(null)}>
                <Icon name="x" size={12} /> Close
              </button>
            </div>

            <div className="space-y-3 px-5 py-4 text-[13px]">
              {dialog.loading && <div className="text-[12px] text-inkmuted">Checking existing records...</div>}

              {dialog.error && (
                <div className="rounded border border-danger bg-[#fdf1f1] px-3 py-2 text-danger">{dialog.error}</div>
              )}

              {dialog.preview && (
                <>
                  <div className="rounded border border-line bg-[#f8fafc] px-3 py-2 text-[12.5px]">
                    <div><b>Current scope:</b> {SCOPE_TEXT[dialog.row.scope]}</div>
                    <div><b>Changing to:</b> {SCOPE_TEXT[dialog.targetScope]}</div>
                    <div className="mt-1">
                      <b>{dialog.preview.total}</b> record(s) in this business
                      {' - '}{dialog.preview.universal} universal, {dialog.preview.located} location based,{' '}
                      {dialog.preview.legacy} with no assignment yet.
                    </div>
                    <div><b>{dialog.preview.locations.length}</b> location(s) under this business.</div>
                  </div>

                  {dialog.targetScope === SCOPE_UNIVERSAL && (
                    <div className="rounded border border-line px-3 py-2 text-[12.5px]">
                      Existing records become available in every authorized location. Record ids,
                      transaction references and location assignments are kept - nothing is duplicated.
                    </div>
                  )}

                  {dialog.targetScope === SCOPE_LOCATION && (
                    <>
                      {!dialog.preview.recordScope && (
                        <div className="rounded border border-warnyellow bg-[#fffbe9] px-3 py-2 text-[12.5px]">
                          This master cannot store a per-record location yet. Records saved from now on
                          have no assignment and stay visible in every location; the setting is saved and
                          will apply as soon as records carry an assignment.
                        </div>
                      )}

                      {dialog.preview.recordScope && dialog.preview.legacy > 0 && (
                        <div className="space-y-2">
                          <div className="font-semibold">
                            What should happen to the {dialog.preview.legacy} existing record(s) with no location?
                          </div>

                          <label className="flex cursor-pointer items-start gap-2 rounded border border-line px-3 py-2">
                            <input
                              type="radio"
                              className="mt-0.5 h-4 w-4 accent-brand"
                              checked={dialog.strategy === 'keep-universal'}
                              onChange={() => setDialog((c) => ({ ...c, strategy: 'keep-universal' }))}
                            />
                            <span>
                              <b>Keep them available in every location</b>
                              <div className="text-[11.5px] text-inkmuted">
                                Marks them Universal. No record moves and no transaction reference changes.
                              </div>
                            </span>
                          </label>

                          <label className="flex cursor-pointer items-start gap-2 rounded border border-line px-3 py-2">
                            <input
                              type="radio"
                              className="mt-0.5 h-4 w-4 accent-brand"
                              checked={dialog.strategy === 'assign'}
                              onChange={() => setDialog((c) => ({ ...c, strategy: 'assign' }))}
                            />
                            <span className="min-w-0">
                              <b>Assign them to one location</b>
                              <div className="text-[11.5px] text-inkmuted">
                                Shared records are never split arbitrarily - choose the location they belong to.
                              </div>
                              {dialog.strategy === 'assign' && (
                                <select
                                  className="f-input mt-1 h-8 max-w-[260px] text-[12px]"
                                  value={dialog.locationId}
                                  onChange={(e) => setDialog((c) => ({ ...c, locationId: e.target.value }))}
                                >
                                  {!dialog.preview.locations.length && <option value="">No locations</option>}
                                  {dialog.preview.locations.map((loc) => (
                                    <option key={loc.id} value={loc.id}>
                                      {loc.label}{loc.city ? ' - ' + loc.city : ''}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </span>
                          </label>
                        </div>
                      )}

                      {dialog.preview.recordScope && dialog.preview.legacy === 0 && (
                        <div className="rounded border border-line px-3 py-2 text-[12.5px]">
                          Every existing record already has an assignment, so no conversion is needed.
                        </div>
                      )}
                    </>
                  )}

                  <div className="text-[11.5px] text-inkmuted">
                    Existing records are preserved. Nothing is deleted, duplicated or re-pointed.
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 border-t border-line px-5 py-3">
              <button
                type="button"
                className="btn btn-primary"
                disabled={dialog.busy || dialog.loading || !dialog.preview}
                onClick={save}
              >
                {dialog.busy ? <span className="spin" /> : <Icon name="check" size={12} />}
                {dialog.row.scope === dialog.targetScope ? ' Save setting' : ' Confirm and save'}
              </button>
              <button type="button" className="btn" disabled={dialog.busy} onClick={() => setDialog(null)}>
                Cancel
              </button>
              <span className="flex-1" />
              <span className="text-[11px] text-inkmuted">Applies to {dialog.row.label} only</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

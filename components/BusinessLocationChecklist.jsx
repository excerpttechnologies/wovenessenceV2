'use client';
import { useEffect, useRef, useState } from 'react';

/* Reusable multi-select Business -> Location checkbox tree for Loyalty Point
   Add / Edit modals (/admin/setting/loyaltypoint).

   - Dynamically fetches all Businesses and Company Locations from MongoDB.
   - Select All / Deselect All with real DOM indeterminate state.
   - Parent business checkbox selects/deselects all its locations and shows
     indeterminate when only some of its locations are checked.
   - Empty selection strictly means "Not applicable anywhere". */

function IndeterminateCheckbox({ checked, indeterminate, onChange, disabled, label, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = Boolean(indeterminate && !checked);
  }, [indeterminate, checked]);

  return (
    <label className={`inline-flex cursor-pointer items-center gap-2 select-none ${disabled ? 'opacity-60 cursor-not-allowed' : ''} ${className}`}>
      <input
        ref={ref}
        type="checkbox"
        className="h-4 w-4 accent-[#0c2340]"
        checked={Boolean(checked)}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}

export default function BusinessLocationChecklist({
  value,
  onChange,
  error,
  disabled = false,
  searchable = true,
  showLocationPrefixes = false,
  defaultPrefix = '',
  helperText = 'If no business/location is selected, this configuration will not apply anywhere. Newly added businesses or locations are not automatically eligible.',
}) {
  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadErr('');
    fetch('/api/loyalty-point/applicability-options', { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || 'Could not load businesses and locations.');
        return d;
      })
      .then((d) => {
        if (!alive) return;
        setBusinesses(Array.isArray(d.businesses) ? d.businesses : []);
      })
      .catch((err) => {
        if (!alive) return;
        setLoadErr(err.message || 'Could not load businesses and locations.');
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const selectedLocSet = new Set(Array.isArray(value?.applicableLocationIds) ? value.applicableLocationIds.map(String) : []);
  const locationPrefixes = value?.locationPrefixes && typeof value.locationPrefixes === 'object' ? value.locationPrefixes : {};
  const allLocationIds = businesses.flatMap((b) => (b.locations || []).map((l) => l.id));
  const selectedCount = allLocationIds.filter((id) => selectedLocSet.has(id)).length;
  const totalCount = allLocationIds.length;
  const allChecked = totalCount > 0 && selectedCount === totalCount;
  const someChecked = selectedCount > 0 && selectedCount < totalCount;

  const q = search.trim().toLowerCase();
  const visibleBusinesses = q
    ? businesses
      .map((biz) => {
        const bizMatch = biz.name.toLowerCase().includes(q);
        const locs = bizMatch ? (biz.locations || []) : (biz.locations || []).filter((l) => l.name.toLowerCase().includes(q));
        return bizMatch || locs.length ? { ...biz, locations: locs } : null;
      })
      .filter(Boolean)
    : businesses;

  function emit(nextLocSet, nextPrefixes = locationPrefixes) {
    const nextLocIds = [...nextLocSet];
    const nextBizIds = [];
    for (const biz of businesses) {
      const bizLocIds = (biz.locations || []).map((l) => l.id);
      if (bizLocIds.some((id) => nextLocSet.has(id))) {
        nextBizIds.push(biz.id);
      }
    }
    const cleanPrefixes = {};
    for (const [k, v] of Object.entries(nextPrefixes || {})) {
      if (nextLocSet.has(k) && String(v ?? '').trim()) {
        cleanPrefixes[k] = String(v);
      }
    }
    onChange({
      applicableLocationIds: nextLocIds,
      applicableBusinessIds: nextBizIds,
      applicabilityConfigured: true,
      ...(showLocationPrefixes ? { locationPrefixes: cleanPrefixes } : {}),
    });
  }

  function updatePrefix(locId, nextVal) {
    const nextPrefixes = { ...locationPrefixes };
    if (String(nextVal ?? '').trim()) nextPrefixes[locId] = nextVal;
    else delete nextPrefixes[locId];
    emit(selectedLocSet, nextPrefixes);
  }

  function toggleAll(checked) {
    emit(checked ? new Set(allLocationIds) : new Set());
  }

  function toggleBusiness(biz, checked) {
    const next = new Set(selectedLocSet);
    for (const loc of (biz.locations || [])) {
      if (checked) next.add(loc.id);
      else next.delete(loc.id);
    }
    emit(next);
  }

  function toggleLocation(locId, checked) {
    const next = new Set(selectedLocSet);
    if (checked) next.add(locId);
    else next.delete(locId);
    emit(next);
  }

  return (
    <div className="mt-1 border-t border-line pt-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[12px] font-bold uppercase tracking-wide text-ink">
          Applicable Business / Locations
        </span>
        <span className={'pill ' + (selectedCount > 0 ? 'pill-green' : 'pill-grey')}>
          {totalCount === 0
            ? 'Loading…'
            : selectedCount === 0
              ? '0 selected — Not Applicable anywhere'
              : selectedCount === totalCount
                ? `All ${totalCount} locations selected`
                : `${selectedCount} of ${totalCount} locations selected`}
        </span>
      </div>

      {loading && (
        <div className="flex items-center gap-2 rounded-md border border-line bg-[#f8fafc] px-3 py-3 text-[13px] text-inkmuted">
          <span className="spin" style={{ width: 14, height: 14 }} /> Loading businesses and locations…
        </div>
      )}

      {!loading && loadErr && (
        <div className="flash flash-err">{loadErr}</div>
      )}

      {!loading && !loadErr && businesses.length > 0 && (
        <div className="rounded-md border border-line bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-[#f8fafc] px-3 py-2">
            <IndeterminateCheckbox
              checked={allChecked}
              indeterminate={someChecked}
              disabled={disabled || totalCount === 0}
              onChange={toggleAll}
              label={<span className="text-[13px] font-semibold text-ink">Select All</span>}
            />
            {searchable && (
              <input
                type="search"
                className="f-input !h-[28px] !w-[180px] text-[12px]"
                placeholder="Search business/location…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                disabled={disabled}
              />
            )}
            <div className="flex items-center gap-2 text-[12px]">
              <button
                type="button"
                className="text-brand-link hover:underline disabled:opacity-50"
                disabled={disabled || totalCount === 0}
                onClick={() => toggleAll(true)}
              >
                Select All
              </button>
              <span className="text-inkmuted">|</span>
              <button
                type="button"
                className="text-brand-link hover:underline disabled:opacity-50"
                disabled={disabled || selectedCount === 0}
                onClick={() => toggleAll(false)}
              >
                Deselect All
              </button>
            </div>
          </div>

          <div className="max-h-[260px] divide-y divide-line overflow-y-auto px-3 py-1">
            {visibleBusinesses.length === 0 ? (
              <div className="py-4 text-center text-[12.5px] text-inkmuted">No matching business or location.</div>
            ) : visibleBusinesses.map((biz) => {
              const locs = biz.locations || [];
              const checkedCount = locs.filter((l) => selectedLocSet.has(l.id)).length;
              const bizAll = locs.length > 0 && checkedCount === locs.length;
              const bizSome = checkedCount > 0 && checkedCount < locs.length;
              return (
                <div key={biz.id} className="py-2">
                  <div className="flex items-center justify-between gap-2">
                    <IndeterminateCheckbox
                      checked={bizAll}
                      indeterminate={bizSome}
                      disabled={disabled || locs.length === 0}
                      onChange={(chk) => toggleBusiness(biz, chk)}
                      label={
                        <span className="text-[13px] font-semibold text-ink">
                          {biz.name}
                          {locs.length === 0 && <span className="ml-1.5 text-[11px] font-normal text-inkmuted">(No locations)</span>}
                        </span>
                      }
                    />
                    {locs.length > 0 && (
                      <span className="text-[11.5px] text-inkmuted">
                        {checkedCount}/{locs.length}
                      </span>
                    )}
                  </div>
                  {locs.length > 0 && (
                    <div className="mt-1.5 grid grid-cols-1 gap-1.5 pl-6 sm:grid-cols-2">
                      {locs.map((loc) => {
                        const isChecked = selectedLocSet.has(loc.id);
                        return (
                          <div key={loc.id} className="flex items-center justify-between gap-2">
                            <label
                              className={`inline-flex min-w-0 cursor-pointer items-center gap-2 text-[12.5px] text-ink select-none ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
                            >
                              <input
                                type="checkbox"
                                className="h-3.5 w-3.5 shrink-0 accent-[#0c2340]"
                                checked={isChecked}
                                disabled={disabled}
                                onChange={(e) => toggleLocation(loc.id, e.target.checked)}
                              />
                              <span className="truncate" title={loc.name}>{loc.name}</span>
                            </label>
                            {showLocationPrefixes && isChecked && (
                              <input
                                type="text"
                                className="f-input !h-[24px] !w-[76px] shrink-0 text-[11px]"
                                placeholder={defaultPrefix || 'Prefix'}
                                title={`Optional prefix override for ${loc.name}`}
                                value={locationPrefixes[loc.id] || ''}
                                disabled={disabled}
                                onChange={(e) => updatePrefix(loc.id, e.target.value)}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <p className="mt-1.5 text-[11.5px] text-inkmuted">
        {helperText}
      </p>
      {error && <div className="mt-1 text-[12px] text-[#c0392b]">{error}</div>}
    </div>
  );
}

'use client';
import { useState } from 'react';
import ListView from '@/components/ListView';
import Icon from '@/components/Icon';
import BusinessLocationChecklist from '@/components/BusinessLocationChecklist';
import { FIELDS } from './fields';

/* Contact Types - list & modal form with multi-business / multi-location
   applicability and optional per-location prefix overrides in ONE record. */

function LocationTags({ row }) {
  const [expanded, setExpanded] = useState(false);
  const labels = Array.isArray(row.applicabilityLocationLabels) ? row.applicabilityLocationLabels : [];
  const configured = row.applicabilityConfigured === true;

  if (configured && labels.length === 0) {
    return (
      <span className="pill pill-grey inline-flex items-center whitespace-nowrap" title="No location selected — not applicable for new contact assignment.">
        NOT APPLICABLE
      </span>
    );
  }
  if (!configured) {
    return (
      <span className="pill pill-grey inline-flex items-center whitespace-nowrap" title="Legacy configuration — edit to assign explicit locations.">
        {row.businessName ? `${row.businessName} (Legacy)` : 'All Branches (Legacy)'}
      </span>
    );
  }
  if (row.applicabilityAllConfigured) {
    return (
      <span className="pill pill-green inline-flex items-center whitespace-nowrap" title={labels.join(', ')}>
        ALL CONFIGURED ({labels.length})
      </span>
    );
  }

  const MAX_VISIBLE = 2;
  const shown = expanded ? labels : labels.slice(0, MAX_VISIBLE);
  const hiddenCount = Math.max(0, labels.length - MAX_VISIBLE);
  return (
    <div className="flex max-w-[260px] flex-wrap items-center gap-1" title={labels.join(', ')}>
      {shown.map((label) => (
        <span key={label} className="pill pill-blue inline-flex items-center whitespace-nowrap text-[11px]">
          {label}
        </span>
      ))}
      {hiddenCount > 0 && (
        <button
          type="button"
          className="pill pill-grey inline-flex cursor-pointer items-center whitespace-nowrap text-[11px] hover:opacity-80"
          onClick={(e) => { e.stopPropagation(); setExpanded((v) => !v); }}
        >
          {expanded ? 'Show less' : `+${hiddenCount} more`}
        </button>
      )}
    </div>
  );
}

const MODAL_FIELDS = [
  ...FIELDS,
  {
    k: 'applicability',
    label: 'Applicable Business / Locations',
    type: 'custom',
    span: 'all',
    def: {
      applicableBusinessIds: [],
      applicableLocationIds: [],
      applicabilityConfigured: true,
      locationPrefixes: {},
    },
    render: ({ value, onChange, data, error }) => {
      const normalizedValue = value && typeof value === 'object' && Array.isArray(value.applicableLocationIds)
        ? value
        : {
            applicableBusinessIds: Array.isArray(data?.applicableBusinessIds) ? data.applicableBusinessIds : [],
            applicableLocationIds: Array.isArray(data?.applicableLocationIds) ? data.applicableLocationIds : [],
            applicabilityConfigured: data?.applicabilityConfigured === true,
            locationPrefixes: data?.locationPrefixes && typeof data.locationPrefixes === 'object' ? data.locationPrefixes : {},
          };
      return (
        <BusinessLocationChecklist
          value={normalizedValue}
          onChange={onChange}
          error={error}
          searchable
          showLocationPrefixes
          defaultPrefix={String(data?.prefix || '')}
          helperText="Select one or more businesses/locations inside this single contact type record. Optional right-hand input overrides the contact code prefix for that location. If no location is selected, this contact type will not apply anywhere."
        />
      );
    },
  },
];

const CONFIG = {
  title: 'Contact Types',
  basePath: '/admin/contact/',
  slugPath: 'contact-type',
  endpoint: '/api/contact-type',
  pager: 'numbered',
  sortable: true,
  scope: ['business'],
  addTitle: 'Add Contact Type',
  formMode: 'modal',
  modalWide: true,
  prepareData: (data) => {
    const app = data?.applicability && typeof data.applicability === 'object'
      ? data.applicability
      : {
          applicableBusinessIds: Array.isArray(data?.applicableBusinessIds) ? data.applicableBusinessIds : [],
          applicableLocationIds: Array.isArray(data?.applicableLocationIds) ? data.applicableLocationIds : [],
          locationPrefixes: data?.locationPrefixes && typeof data.locationPrefixes === 'object' ? data.locationPrefixes : {},
        };
    return {
      ...data,
      applicableBusinessIds: Array.isArray(app.applicableBusinessIds) ? app.applicableBusinessIds : [],
      applicableLocationIds: Array.isArray(app.applicableLocationIds) ? app.applicableLocationIds : [],
      locationPrefixes: app.locationPrefixes && typeof app.locationPrefixes === 'object' ? app.locationPrefixes : {},
      applicabilityConfigured: true,
    };
  },
  columns: [
    { k: 'name', t: 'Type Name' },
    { k: 'contactType', t: 'Contact Type' },
    { k: 'prefix', t: 'Prefix' },
    { k: 'status', t: 'Status' },
    {
      k: 'loyaltySchemeId',
      t: 'Loyalty Points',
      value: (r) => r.loyaltySchemeName || 'Not Applicable',
      render: (r) => {
        const hasScheme = Boolean(r.loyaltySchemeId && r.loyaltySchemeName);
        if (!hasScheme) {
          return (
            <span className="pill pill-grey inline-flex items-center gap-1">
              Not Applicable
            </span>
          );
        }
        const inactive = r.loyaltySchemeActive === false;
        return (
          <span className={'pill inline-flex items-center gap-1 ' + (inactive ? 'pill-yellow' : 'pill-green')}>
            <Icon name={inactive ? 'x' : 'checkCircle'} size={12} stroke={2.2} />
            {r.loyaltySchemeName}{inactive ? ' (Inactive)' : ''}
          </span>
        );
      },
    },
    {
      k: 'businessId',
      t: 'Business Name',
      f: 'ref',
      value: (r) => r.businessName || 'All Branches',
      render: (r) => {
        const labels = Array.isArray(r.applicabilityBusinessLabels) ? r.applicabilityBusinessLabels : [];
        if (r.applicabilityConfigured && labels.length === 0) {
          return <span className="pill pill-grey">Not Applicable</span>;
        }
        if (labels.length > 1) {
          return (
            <div className="flex max-w-[220px] flex-wrap items-center gap-1" title={labels.join(', ')}>
              {labels.slice(0, 2).map((lbl) => (
                <span key={lbl} className="pill pill-blue whitespace-nowrap text-[11px]">{lbl}</span>
              ))}
              {labels.length > 2 && <span className="pill pill-grey text-[11px]">+{labels.length - 2}</span>}
            </div>
          );
        }
        if (!r.businessId && !r.applicabilityConfigured) {
          return <span className="pill pill-green">All Branches</span>;
        }
        return r.businessName || '-';
      },
    },
    {
      k: 'applicableLocationIds',
      t: 'Applicable Locations',
      value: (r) => (
        r.applicabilityAllConfigured
          ? 'ALL CONFIGURED LOCATIONS'
          : (Array.isArray(r.applicabilityLocationLabels) && r.applicabilityLocationLabels.length
              ? r.applicabilityLocationLabels.join(', ')
              : 'NOT APPLICABLE')
      ),
      render: (r) => <LocationTags row={r} />,
    },
  ],
  fields: MODAL_FIELDS,
};

export default function ContacttypeListPage() {
  return <ListView cfg={CONFIG} />;
}

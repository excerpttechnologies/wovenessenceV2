'use client';
import { useState } from 'react';
import ListView from '@/components/ListView';
import Icon from '@/components/Icon';
import BusinessLocationChecklist from '@/components/BusinessLocationChecklist';
import { FIELDS } from './fields';

/* Loyalty Point Schemes (/admin/setting/loyaltypoint) -
   Manage multiple loyalty point schemes with explicit business & location
   applicability checkboxes. Empty selection strictly means "Not Applicable". */

function fmtDate(ymd) {
  if (!ymd) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd));
  if (!m) return String(ymd);
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function ApplicabilityTags({ row }) {
  const [expanded, setExpanded] = useState(false);
  const labels = Array.isArray(row.applicabilityLabels) ? row.applicabilityLabels : [];
  const configured = row.applicabilityConfigured === true;

  if (configured && labels.length === 0) {
    return (
      <span className="pill pill-grey inline-flex items-center whitespace-nowrap" title="No business or location selected — this scheme applies nowhere.">
        NOT APPLICABLE
      </span>
    );
  }

  if (row.applicabilityAllConfigured) {
    return (
      <span
        className="pill pill-green inline-flex items-center whitespace-nowrap"
        title={labels.join(', ')}
      >
        ALL CONFIGURED LOCATIONS ({labels.length})
      </span>
    );
  }

  if (!configured && labels.length === 0) {
    return <span className="pill pill-grey inline-flex items-center whitespace-nowrap">NOT APPLICABLE</span>;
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
    def: { applicableBusinessIds: [], applicableLocationIds: [], applicabilityConfigured: true },
    render: ({ value, onChange, data, error }) => {
      const normalizedValue = value && typeof value === 'object' && Array.isArray(value.applicableLocationIds)
        ? value
        : {
            applicableBusinessIds: Array.isArray(data?.applicableBusinessIds) ? data.applicableBusinessIds : [],
            applicableLocationIds: Array.isArray(data?.applicableLocationIds) ? data.applicableLocationIds : [],
            applicabilityConfigured: data?.applicabilityConfigured === true,
          };
      return (
        <BusinessLocationChecklist
          value={normalizedValue}
          onChange={onChange}
          error={error}
        />
      );
    },
  },
];

const CONFIG = {
  title: 'Loyalty Point',
  basePath: '/admin/setting/',
  slugPath: 'loyaltypoint',
  endpoint: '/api/loyalty-point',
  pager: 'numbered',
  sortable: true,
  scope: ['business'],
  addTitle: 'Add Loyalty Scheme',
  formMode: 'modal',
  modalWide: true,
  prepareData: (data) => {
    const app = data?.applicability && typeof data.applicability === 'object'
      ? data.applicability
      : {
          applicableBusinessIds: Array.isArray(data?.applicableBusinessIds) ? data.applicableBusinessIds : [],
          applicableLocationIds: Array.isArray(data?.applicableLocationIds) ? data.applicableLocationIds : [],
        };
    return {
      ...data,
      applicableBusinessIds: Array.isArray(app.applicableBusinessIds) ? app.applicableBusinessIds : [],
      applicableLocationIds: Array.isArray(app.applicableLocationIds) ? app.applicableLocationIds : [],
      applicabilityConfigured: true,
    };
  },
  columns: [
    { k: 'loyaltyPointName', t: 'Scheme Name' },
    {
      k: 'active',
      t: 'Active',
      render: (r) => {
        const isYes = String(r.active || '').toLowerCase() === 'yes';
        return (
          <span className={'pill inline-flex items-center gap-1 ' + (isYes ? 'pill-green' : 'pill-red')}>
            <Icon name={isYes ? 'checkCircle' : 'x'} size={12} stroke={2.2} />
            {isYes ? 'Active' : 'Inactive'}
          </span>
        );
      },
    },
    {
      k: 'loyaltyPointsApplicable',
      t: 'Loyalty Applicable',
      render: (r) => {
        const isYes = String(r.loyaltyPointsApplicable || '').toLowerCase() !== 'no';
        return (
          <span className={'pill inline-flex items-center gap-1 ' + (isYes ? 'pill-green' : 'pill-grey')}>
            {isYes ? 'YES' : 'NO'}
          </span>
        );
      },
    },
    {
      k: 'applicabilityLabels',
      t: 'Applicable Businesses / Locations',
      value: (r) => (
        r.applicabilityAllConfigured
          ? 'ALL CONFIGURED LOCATIONS'
          : (Array.isArray(r.applicabilityLabels) && r.applicabilityLabels.length
              ? r.applicabilityLabels.join(', ')
              : 'NOT APPLICABLE')
      ),
      render: (r) => <ApplicabilityTags row={r} />,
    },
    { k: 'pointsToInr', t: '1 Pt = INR' },
    { k: 'purchaseAmountForOnePoint', t: 'Purchase Amt / 1 Pt' },
    {
      k: 'fromDate',
      t: 'From Date',
      value: (r) => (r.fromDate ? fmtDate(r.fromDate) : '—'),
      render: (r) => fmtDate(r.fromDate),
    },
    {
      k: 'toDate',
      t: 'To Date',
      value: (r) => (r.toDate ? fmtDate(r.toDate) : '—'),
      render: (r) => fmtDate(r.toDate),
    },
    {
      k: 'pointsExpireAfter',
      t: 'Expires After',
      value: (r) => (r.pointsExpireAfter ? `${r.pointsExpireAfter} Months` : '—'),
      render: (r) => (r.pointsExpireAfter ? `${r.pointsExpireAfter} Months` : '—'),
    },
    { k: 'otpRequired', t: 'OTP Required' },
    {
      k: 'redeemTiming',
      t: 'Redeem Points',
      value: (r) => (String(r.redeemTiming || '').toLowerCase() === 'instant' ? 'Redeem Instantly (Same Day)' : 'Redeem From Next Day'),
      render: (r) => (String(r.redeemTiming || '').toLowerCase() === 'instant' ? 'Redeem Instantly (Same Day)' : 'Redeem From Next Day'),
    },
  ],
  fields: MODAL_FIELDS,
};

export default function LoyaltypointPage() {
  return <ListView cfg={CONFIG} />;
}

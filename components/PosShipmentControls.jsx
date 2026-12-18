'use client';
import {
  DEFAULT_SHIPMENT_DETAILS,
  SHIPMENT_PROVIDERS,
  SHIPMENT_GST_RATES,
  computeShipmentTotals,
  isShipmentEnabled,
  providerDisplayLabel,
} from '@/lib/posShipping';

const fmt2 = (v) => (Number(v) || 0).toFixed(2);

/**
 * Shared Shipment Charges form section reused by MultiplePayDialog and
 * PosTill's "Add Shipping Charge" dialog.
 */
export default function PosShipmentControls({
  value,
  onChange,
  isInterstate = false,
  compact = false,
}) {
  const current = value || {};
  const enabled = isShipmentEnabled(current.enabled);
  const provider = enabled && SHIPMENT_PROVIDERS.includes(current.provider) ? current.provider : (enabled ? 'Porter' : '');
  const gstRate = current.gstRate ?? 18;
  const taxInclusive = enabled && Boolean(current.taxInclusive);
  const amountInput = !enabled
    ? ''
    : (current.amountInput !== undefined
      ? current.amountInput
      : (Number(current.amount || 0) > 0 ? String(current.amount) : ''));

  const computed = computeShipmentTotals(
    enabled ? { ...current, provider, amount: amountInput === '' ? 0 : Number(amountInput) } : DEFAULT_SHIPMENT_DETAILS,
    { isInterstate },
  );

  function updateField(patch) {
    const nextEnabled = patch.enabled !== undefined ? isShipmentEnabled(patch.enabled) : enabled;
    if (!nextEnabled) {
      onChange({
        ...DEFAULT_SHIPMENT_DETAILS,
        enabled: false,
        amountInput: '',
        legacyAmount: 0,
      });
      return;
    }
    const merged = {
      ...current,
      enabled: true,
      provider: provider || 'Porter',
      gstRate,
      taxInclusive,
      amountInput,
      ...patch,
    };
    const nextAmt = merged.amountInput === '' ? 0 : Number(merged.amountInput);
    const nextComputed = computeShipmentTotals(
      { ...merged, amount: Number.isFinite(nextAmt) ? nextAmt : 0 },
      { isInterstate },
    );
    onChange({
      ...merged,
      ...nextComputed,
      amountInput: merged.amountInput,
      legacyAmount: 0,
    });
  }

  return (
    <div className={'rounded border border-line bg-[#f8fafc] ' + (compact ? 'p-2.5' : 'p-3.5')}>
      <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-semibold text-ink">
        <input
          type="checkbox"
          className="h-4 w-4 accent-brand"
          checked={enabled}
          onChange={(e) => {
            const checked = e.target.checked;
            if (!checked) {
              updateField({ enabled: false });
              return;
            }
            updateField({
              enabled: true,
              provider: SHIPMENT_PROVIDERS.includes(current.provider) ? current.provider : 'Porter',
              customProvider: current.customProvider || '',
              gstRate: current.gstRate ?? 18,
              taxInclusive: Boolean(current.taxInclusive),
              amountInput,
            });
          }}
        />
        <span>Add Shipment Charges</span>
      </label>

      {enabled && (
        <div className="mt-2.5 space-y-2">
          <div className="grid gap-2 sm:grid-cols-4">
            <label className="field-label">
              Delivery Service *
              <select
                className="f-input"
                value={provider}
                onChange={(e) => updateField({
                  provider: e.target.value,
                  customProvider: e.target.value === 'Other' ? (current.customProvider || '') : '',
                })}
              >
                {SHIPMENT_PROVIDERS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </label>

            {provider === 'Other' && (
              <label className="field-label">
                Service Name *
                <input
                  className="f-input"
                  type="text"
                  placeholder="Enter delivery service"
                  value={current.customProvider || ''}
                  onChange={(e) => updateField({ customProvider: e.target.value })}
                />
              </label>
            )}

            <label className="field-label">
              Shipment Amount (₹) *
              <input
                className="f-input"
                type="number"
                min="0"
                step="0.01"
                placeholder="e.g. 150"
                value={amountInput}
                onWheel={(e) => e.currentTarget.blur()}
                onChange={(e) => updateField({ amountInput: e.target.value })}
              />
            </label>

            <label className="field-label">
              GST Rate (%)
              <select
                className="f-input"
                value={String(gstRate)}
                onChange={(e) => updateField({ gstRate: Number(e.target.value) })}
              >
                {SHIPMENT_GST_RATES.map((rate) => (
                  <option key={rate} value={String(rate)}>
                    {rate === 18 ? '18% (Default)' : `${rate}%`}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-ink">
              <input
                type="checkbox"
                className="h-3.5 w-3.5 accent-brand"
                checked={taxInclusive}
                onChange={(e) => updateField({ taxInclusive: e.target.checked })}
              />
              <span>Amount is GST-Inclusive</span>
            </label>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-inkmuted">
              <span>Service: <b className="text-ink">{providerDisplayLabel(computed) || '-'}</b></span>
              <span>Base: <b className="text-ink">₹{fmt2(computed.taxableAmount)}</b></span>
              {computed.igst > 0 ? (
                <span>IGST ({computed.gstRate}%): <b className="text-ink">₹{fmt2(computed.igst)}</b></span>
              ) : (
                <>
                  <span>CGST ({computed.gstRate / 2}%): <b className="text-ink">₹{fmt2(computed.cgst)}</b></span>
                  <span>SGST ({computed.gstRate / 2}%): <b className="text-ink">₹{fmt2(computed.sgst)}</b></span>
                </>
              )}
              <span>Total GST: <b className="text-ink">₹{fmt2(computed.totalGst)}</b></span>
              <span className="text-brand">Total Shipment: <b>₹{fmt2(computed.totalAmount)}</b></span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

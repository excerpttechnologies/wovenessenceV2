import { PURCHASE_RETURN_REASONS } from '@/lib/purchaseReturnReasons';

export default function PurchaseReturnReasonFields({ item, barcode, onChange, disabled = false }) {
  return (
    <div className="min-w-44 space-y-1">
      <select
        className="f-input"
        aria-label={`Return reason for ${barcode}`}
        value={item.returnReason || ''}
        disabled={disabled}
        onChange={(event) => onChange({ returnReason: event.target.value, otherReturnReason: '' })}
      >
        <option value="">Select reason</option>
        {PURCHASE_RETURN_REASONS.map((reason) => <option key={reason} value={reason}>{reason}</option>)}
      </select>
      {item.returnReason === 'Other' && (
        <input
          className="f-input"
          aria-label={`Other return reason for ${barcode}`}
          placeholder="Enter return reason"
          value={item.otherReturnReason || ''}
          disabled={disabled}
          onChange={(event) => onChange({ otherReturnReason: event.target.value })}
        />
      )}
    </div>
  );
}
